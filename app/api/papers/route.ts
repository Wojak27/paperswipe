import { NextRequest, NextResponse } from 'next/server';
import { fetchPapersByArxivCategoryKeywords, searchByKeyword, DBPaper } from '@/lib/papers';
import { rankBySeeds, deduplicatePapers } from '@/lib/recs';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';
import { generateQueriesFromSeeds } from '@/lib/seed-query-generator';

export const runtime = 'edge';

interface SeedPaperMeta {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  pdf_url: string;
  abs_url: string;
}

type FeedMode = 'new' | 'relevant' | 'smart' | 'related' | 'references';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const catsParam = searchParams.get('cats');
    const seedsParam = searchParams.get('seeds');
    const cursor = searchParams.get('cursor');
    const mode = searchParams.get('mode') as FeedMode | null;

    const categories = catsParam ? catsParam.split(',') : [];

    // NEW mode: Allow anonymous users with infinite scroll
    if (mode === 'new') {
      const start = parseInt(cursor || '0', 10);
      const cats = categories.length > 0 ? categories : ['cs.AI', 'cs.LG'];

      // Get authenticated user to filter out their saved papers (optional for NEW mode)
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();

      // Database-first approach: Query papers from database instead of hitting arXiv API
      // This scales to thousands of concurrent users with zero API rate limit issues
      const cutoffDate = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

      let query = supabase
        .from('papers')
        .select('*')
        .gte('published_at', cutoffDate)
        .order('published_at', { ascending: false })
        .range(start, start + 19); // Fetch 20 papers

      // Filter by categories if specified
      if (cats.length > 0) {
        query = query.overlaps('categories', cats);
      }

      const { data: papers, error } = await query;

      if (error) {
        console.error('[NEW Mode] Database query error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch papers' },
          { status: 500 }
        );
      }

      // Convert database papers to Paper format
      let filteredPapers = papers || [];

      // If user is authenticated, filter out already-interacted papers
      if (user) {
        const { data: interactions } = await supabase
          .from('interactions')
          .select('paper_id')
          .eq('user_id', user.id)
          .in('action', ['hot', 'bookmark', 'skip']);

        if (interactions && interactions.length > 0) {
          const excludedPaperIds = new Set(interactions.map(i => i.paper_id));
          filteredPapers = filteredPapers.filter(p => !excludedPaperIds.has(p.id));
        }

        // Track impressions for authenticated users
        if (filteredPapers.length > 0) {
          await trackImpressions(user.id, filteredPapers.map(p => p.id), supabase);
        }
      }

      return NextResponse.json({
        items: filteredPapers,
        nextCursor: (papers?.length || 0) === 20 ? (start + 20).toString() : null,
        hasMore: (papers?.length || 0) === 20,
        mode: 'new',
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      });
    }

    // Get authenticated user to filter out their saved papers
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    let excludedPaperIds: Set<string> = new Set();

    // If user is authenticated, fetch their already-interacted papers
    if (user) {
      const { data: interactions } = await supabase
        .from('interactions')
        .select('paper_id')
        .eq('user_id', user.id)
        .in('action', ['hot', 'bookmark', 'skip']);

      if (interactions && interactions.length > 0) {
        excludedPaperIds = new Set(interactions.map(i => i.paper_id));
      }
    }

    // Check if using feed mode (relevant/smart/related/references)
    if (mode && ['relevant', 'smart', 'related', 'references'].includes(mode) && user) {
      // For related/references, we need a seed paper ID
      const seed = searchParams.get('seed');
      if ((mode === 'related' || mode === 'references') && !seed) {
        return NextResponse.json({ error: 'Seed paper required for this mode' }, { status: 400 });
      }
      return await getFeedModeResponse(mode, user.id, supabase, excludedPaperIds, categories, seed || undefined);
    }

    // Decode seeds if provided
    let seedIds: string[] = [];
    // ... (existing code) ...

    /**
     * Get papers from pre-computed slate for the specified feed mode
     */
    async function getFeedModeResponse(
      mode: FeedMode,
      userId: string,
      supabase: any,
      excludedPaperIds: Set<string>,
      categories: string[] = [],
      seedId?: string
    ): Promise<NextResponse> {
      const today = new Date().toISOString().split('T')[0];

      // handle related/references on-the-fly (no pre-computed slates for these context-dependent modes)
      if (mode === 'related' || mode === 'references') {
        return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds, categories, seedId);
      }

      // Check if Smart mode is allowed for this user
      if (mode === 'smart') {
        const { data: profile } = await supabase
          .from('profiles')
          .select('subscription_tier')
          .eq('user_id', userId)
          .single();

        if (profile?.subscription_tier !== 'pro') {
          return NextResponse.json(
            { error: 'Smart mode requires Pro subscription' },
            { status: 403 }
          );
        }
      }

      // Get today's slate for this user and mode
      const { data: slate, error: slateError } = await supabase
        .from('user_slates')
        .select('paper_ids')
        .eq('user_id', userId)
        .eq('date', today)
        .eq('mode', mode)
        .single();

      if (slateError || !slate || !slate.paper_ids || slate.paper_ids.length === 0) {
        console.log(`[Feed Mode] No slate found for user ${userId}, mode ${mode}, date ${today}`);
        if (slateError) console.log(`[Feed Mode] Error:`, slateError);

        console.log(`[Feed Mode] Falling back to live generation`);

        // Fallback: generate on-the-fly (this should rarely happen)
        return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds, categories);
      }
      // Use the slate we found
      const { data: papers } = await supabase
        .from('papers')
        .select('*')
        .in('id', slate.paper_ids.slice(0, 20));

      if (!papers || papers.length === 0) {
        console.log(`[Feed Mode] Papers not found for slate IDs`);
        return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds, categories);
      }

      // Preserve slate order
      const paperMap = new Map(papers.map((p: any) => [p.id, p]));
      let orderedPapers = slate.paper_ids
        .slice(0, 20)
        .map((id: string) => paperMap.get(id))
        .filter(Boolean);

      // Track impressions
      await trackImpressions(userId, orderedPapers.map((p: any) => p.id), supabase);

      return NextResponse.json({
        items: orderedPapers,
        nextCursor: null,
        mode
      });
    }

    /**
     * Generate feed mode response live (fallback when slate doesn't exist)
     * Actually generates the slate synchronously and returns the result
     */
    async function generateFeedModeLive(
      mode: FeedMode,
      userId: string,
      supabase: any,
      excludedPaperIds: Set<string>,
      categories: string[] = [],
      seedId?: string
    ): Promise<NextResponse> {
      console.log(`[On-Demand Generation] Generating slate for user ${userId}, mode ${mode}`);

      // Special handling for Related/References modes
      if (mode === 'related' || mode === 'references') {
        if (!seedId) throw new Error('Seed ID missing for related/references mode');

        // Fetch seed paper to get related/referenced works
        const { data: seedPaper } = await supabase
          .from('papers')
          .select('openalex_data')
          .eq('id', seedId)
          .single();

        if (!seedPaper || !seedPaper.openalex_data) {
          throw new Error('Seed paper not found or missing OpenAlex data');
        }

        let targetIds: string[] = [];
        if (mode === 'related') {
          targetIds = (seedPaper.openalex_data.related_works || []).map((url: string) => url); // URLs are IDs
        } else {
          targetIds = (seedPaper.openalex_data.referenced_works || []).map((url: string) => url);
        }

        // Filter excluded
        targetIds = targetIds.filter(id => !excludedPaperIds.has(id));

        if (targetIds.length === 0) {
          return NextResponse.json({
            items: [],
            nextCursor: null,
            mode,
            message: 'No more related papers found.'
          });
        }

        // Fetch these papers from DB
        let { data: papers } = await supabase
          .from('papers')
          .select('*')
          .in('id', targetIds.slice(0, 50)); // Limit batch

        // TODO: Ideally we'd fetch missing ones from OpenAlex API here, 
        // but for now we only show what's in our DB.

        if (!papers || papers.length === 0) {
          return NextResponse.json({ items: [], nextCursor: null, mode });
        }

        // Track impressions
        await trackImpressions(userId, papers.map((p: any) => p.id), supabase);

        return NextResponse.json({
          items: papers,
          nextCursor: null,
          mode
        });
      }

      const today = new Date().toISOString().split('T')[0];

      try {
        // Generate slates synchronously (we need the result immediately)
        await generateAndStoreSlates(userId, today, supabase, excludedPaperIds);

        // Now fetch the generated slate
        const { data: slate } = await supabase
          .from('user_slates')
          .select('paper_ids')
          .eq('user_id', userId)
          .eq('date', today)
          .eq('mode', mode)
          .single();

        if (!slate || !slate.paper_ids || slate.paper_ids.length === 0) {
          console.error('[On-Demand Generation] Slate generation succeeded but no paper IDs found');
          throw new Error('No papers in generated slate');
        }

        // Get full paper data
        const { data: papers } = await supabase
          .from('papers')
          .select('*')
          .in('id', slate.paper_ids.slice(0, 20));

        if (!papers || papers.length === 0) {
          console.error('[On-Demand Generation] No papers found for generated slate IDs');
          throw new Error('No papers found for slate');
        }

        // ... (rest of re-ordering logic) ...
        // Preserve slate order
        const paperMap = new Map(papers.map((p: any) => [p.id, p]));
        let orderedPapers = slate.paper_ids
          .slice(0, 20)
          .map((id: string) => paperMap.get(id))
          .filter(Boolean);

        // ... (category filtering) ...

        // Track impressions
        await trackImpressions(userId, orderedPapers.map((p: any) => p.id), supabase);

        return NextResponse.json({
          items: orderedPapers,
          nextCursor: null,
          mode,
          generated: true,
        }, {
          headers: {
            'Cache-Control': 'private, s-maxage=60, stale-while-revalidate=120',
          },
        });

      } catch (error) {
        console.error('[On-Demand Generation] Error:', error);

        // Fallback: Get recent papers, but at least respect the mode intent
        console.log('[On-Demand Generation] Using emergency fallback');

        // Stage 1: Recent papers
        const cutoffDays = mode === 'new' ? 7 : 30;
        let { data: papers } = await supabase
          .from('papers')
          .select('*')
          .gte('published_at', new Date(Date.now() - cutoffDays * 24 * 60 * 60 * 1000).toISOString())
          .order('published_at', { ascending: false })
          .limit(50);

        let filtered = (papers || [])
          .filter((p: any) => !excludedPaperIds.has(p.id));

        // Stage 2: Endless Feed Fallback (All time)
        if (filtered.length < 5) {
          console.log('[On-Demand Generation] Recent fallback returned few papers, trying all-time fallback');
          const { data: olderPapers } = await supabase
            .from('papers')
            .select('*')
            .order('published_at', { ascending: false })
            .limit(100); // larger limit

          if (olderPapers) {
            const existingIds = new Set(filtered.map((p: any) => p.id));
            const olderFiltered = olderPapers.filter((p: any) =>
              !excludedPaperIds.has(p.id) && !existingIds.has(p.id)
            );
            filtered.push(...olderFiltered);
          }
        }

        return NextResponse.json({
          items: filtered.slice(0, 20),
          nextCursor: null,
          mode,
          fallback: true,
          message: 'Using fallback papers.',
        }, {
          headers: {
            'Cache-Control': 'private, s-maxage=30',
          },
        });
      }
    }
    if (seedsParam) {
      try {
        const decoded = Buffer.from(seedsParam, 'base64url').toString('utf-8');
        seedIds = JSON.parse(decoded);
      } catch (e) {
        console.error('Error decoding seeds:', e);
      }
    }

    // Category-based browse
    if (categories.length > 0) {
      let papers = await fetchPapersByArxivCategoryKeywords(categories, 100);
      // Filter by date manually (last 14 days) to maintain behavior
      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
      papers = papers.filter(p => new Date(p.publication_date) >= fourteenDaysAgo);
      const filteredPapers = papers.filter(
        paper => !excludedPaperIds.has(paper.id)
      );
      const deduplicated = deduplicatePapers(filteredPapers);
      const items = deduplicated.slice(0, 20);

      // Store papers for SEO
      await storePapersForSEO(items, supabase);

      return NextResponse.json({
        items,
        nextCursor: null,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      });
    }

    // Default: recent AI/ML papers using Discovery service
    // Fallback to legacy keyword search if discovery fails or for specific cats
    let papers: any[] = [];
    if (categories.length === 0) {
      // Use Discovery (OpenAlex Native Concepts/Topics) for the "General" feed
      const { getTrendingPapers } = await import('@/lib/discovery');
      // AI = C154945302 (handled by default in getTrendingPapers)
      papers = await getTrendingPapers([], 50);
    } else {
      papers = await fetchPapersByArxivCategoryKeywords(categories, 100);
    }
    // Filter by date manually (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    papers = papers.filter(p => new Date(p.published_at) >= sevenDaysAgo);
    const filteredPapers = papers.filter(
      paper => !excludedPaperIds.has(paper.id)
    );
    const deduplicated = deduplicatePapers(filteredPapers);
    const items = deduplicated.slice(0, 20);

    // Store papers for SEO
    await storePapersForSEO(items, supabase);

    return NextResponse.json({
      items,
      nextCursor: null,
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    });
  } catch (error) {
    console.error('Error in /api/papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch papers' },
      { status: 500 }
    );
  }
}

/**
 * Get papers from pre-computed slate for the specified feed mode
 */
async function getFeedModeResponse(
  mode: FeedMode,
  userId: string,
  supabase: any,
  excludedPaperIds: Set<string>,
  categories: string[] = []
): Promise<NextResponse> {
  const today = new Date().toISOString().split('T')[0];

  // Check if Smart mode is allowed for this user
  if (mode === 'smart') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', userId)
      .single();

    if (profile?.subscription_tier !== 'pro') {
      return NextResponse.json(
        { error: 'Smart mode requires Pro subscription' },
        { status: 403 }
      );
    }
  }

  // Get today's slate for this user and mode
  const { data: slate, error: slateError } = await supabase
    .from('user_slates')
    .select('paper_ids')
    .eq('user_id', userId)
    .eq('date', today)
    .eq('mode', mode)
    .single();

  if (slateError || !slate || !slate.paper_ids || slate.paper_ids.length === 0) {
    console.log(`[Feed Mode] No slate found for user ${userId}, mode ${mode}, date ${today}`);
    console.log(`[Feed Mode] Error:`, slateError);
    console.log(`[Feed Mode] Slate data:`, slate);
    console.log(`[Feed Mode] Falling back to live generation`);

    // Fallback: generate on-the-fly (this should rarely happen)
    return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds, categories);
  }

  // Filter out papers user has interacted with since slate generation
  const filteredPaperIds = slate.paper_ids.filter(
    (paperId: string) => !excludedPaperIds.has(paperId)
  );

  if (filteredPaperIds.length === 0) {
    console.log(`[Feed Mode] All slate papers filtered out, generating live`);
    return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds, categories);
  }

  // Get full paper data
  const { data: papers, error: papersError } = await supabase
    .from('papers')
    .select('*')
    .in('id', filteredPaperIds.slice(0, 20));

  if (papersError || !papers || papers.length === 0) {
    console.error('[Feed Mode] Error fetching papers:', papersError);
    return NextResponse.json(
      { error: 'Failed to fetch papers' },
      { status: 500 }
    );
  }

  // Preserve slate order
  const paperMap = new Map(papers.map((p: any) => [p.id, p]));
  let orderedPapers = filteredPaperIds
    .slice(0, 20)
    .map((id: string) => paperMap.get(id))
    .filter(Boolean);

  // Filter by categories if specified
  if (categories.length > 0) {
    orderedPapers = orderedPapers.filter((paper: any) =>
      paper.categories.some((cat: string) => categories.includes(cat))
    );
    console.log(`[Feed Mode] Filtered by categories ${categories.join(',')}: ${orderedPapers.length} papers remain`);
  }

  // Track impressions for these papers
  await trackImpressions(userId, orderedPapers.map((p: any) => p.id), supabase);

  return NextResponse.json({
    items: orderedPapers,
    nextCursor: null,
    mode,
  }, {
    headers: {
      'Cache-Control': 'private, s-maxage=60, stale-while-revalidate=120',
    },
  });
}

/**
 * Generate feed mode response live (fallback when slate doesn't exist)
 * Actually generates the slate synchronously and returns the result
 */
async function generateFeedModeLive(
  mode: FeedMode,
  userId: string,
  supabase: any,
  excludedPaperIds: Set<string>,
  categories: string[] = []
): Promise<NextResponse> {
  console.log(`[On-Demand Generation] Generating slate for user ${userId}, mode ${mode}`);

  const today = new Date().toISOString().split('T')[0];

  try {
    // Generate slates synchronously (we need the result immediately)
    await generateAndStoreSlates(userId, today, supabase, excludedPaperIds);

    // Now fetch the generated slate
    const { data: slate } = await supabase
      .from('user_slates')
      .select('paper_ids')
      .eq('user_id', userId)
      .eq('date', today)
      .eq('mode', mode)
      .single();

    if (!slate || !slate.paper_ids || slate.paper_ids.length === 0) {
      console.error('[On-Demand Generation] Slate generation succeeded but no paper IDs found');
      throw new Error('No papers in generated slate');
    }

    // Get full paper data
    const { data: papers } = await supabase
      .from('papers')
      .select('*')
      .in('id', slate.paper_ids.slice(0, 20));

    if (!papers || papers.length === 0) {
      console.error('[On-Demand Generation] No papers found for generated slate IDs');
      throw new Error('No papers found for slate');
    }

    // Preserve slate order
    const paperMap = new Map(papers.map((p: any) => [p.id, p]));
    let orderedPapers = slate.paper_ids
      .slice(0, 20)
      .map((id: string) => paperMap.get(id))
      .filter(Boolean);

    // Filter by categories if specified
    if (categories.length > 0) {
      orderedPapers = orderedPapers.filter((paper: any) =>
        paper.categories.some((cat: string) => categories.includes(cat))
      );
      console.log(`[On-Demand Generation] Filtered by categories: ${orderedPapers.length} papers remain`);
    }

    // Track impressions
    await trackImpressions(userId, orderedPapers.map((p: any) => p.id), supabase);

    return NextResponse.json({
      items: orderedPapers,
      nextCursor: null,
      mode,
      generated: true, // Indicate this was generated on-demand
    }, {
      headers: {
        'Cache-Control': 'private, s-maxage=60, stale-while-revalidate=120',
      },
    });
  } catch (error) {
    console.error('[On-Demand Generation] Error:', error);

    // Fallback: Get recent papers, but at least respect the mode intent
    console.log('[On-Demand Generation] Using emergency fallback');

    const cutoffDays = mode === 'new' ? 7 : 30;
    const { data: papers } = await supabase
      .from('papers')
      .select('*')
      .gte('published_at', new Date(Date.now() - cutoffDays * 24 * 60 * 60 * 1000).toISOString())
      .order('published_at', { ascending: false })
      .limit(50);

    const filtered = (papers || [])
      .filter((p: any) => !excludedPaperIds.has(p.id))
      .slice(0, 20);

    return NextResponse.json({
      items: filtered,
      nextCursor: null,
      mode,
      fallback: true,
      message: 'Using fallback papers. Please try refreshing in a moment.',
    }, {
      headers: {
        'Cache-Control': 'private, s-maxage=30',
      },
    });
  }
}

/**
 * Proactively store papers in database for SEO
 */
async function storePapersForSEO(
  papers: any[],
  supabase: any
): Promise<void> {
  if (!papers || papers.length === 0) return;

  try {
    const papersToStore = papers.map(paper => ({
      id: paper.id,
      version: paper.version || 1,
      title: paper.title,
      abstract: paper.abstract,
      authors: paper.authors,
      categories: paper.categories,
      published_at: paper.published_at,
      pdf_url: paper.pdf_url,
      abs_url: paper.abs_url,
      code_url: paper.code_url || null,
    }));

    await supabase.from('papers').upsert(papersToStore, {
      onConflict: 'id',
      ignoreDuplicates: false
    });

    console.log(`[SEO] Stored ${papersToStore.length} papers for indexing`);
  } catch (error) {
    console.error('[SEO] Failed to store papers:', error);
  }
}

/**
 * Track paper impressions for no-repeat-today rule
 */
async function trackImpressions(
  userId: string,
  paperIds: string[],
  supabase: any
): Promise<void> {
  if (paperIds.length === 0) return;

  const now = new Date().toISOString();
  const impressions = paperIds.map(paperId => ({
    user_id: userId,
    paper_id: paperId,
    shown_at: now,
  }));

  // Insert impressions (ignore conflicts for today)
  await supabase
    .from('user_impressions')
    .upsert(impressions, {
      onConflict: 'user_id,paper_id,shown_date',
      ignoreDuplicates: true,
    });
}
