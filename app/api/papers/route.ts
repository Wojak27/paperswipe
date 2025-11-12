import { NextRequest, NextResponse } from 'next/server';
import { fetchRecentByCategories } from '@/lib/arxiv';
import { rankBySeeds, deduplicatePapers } from '@/lib/recs';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';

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

type FeedMode = 'new' | 'relevant' | 'smart';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const catsParam = searchParams.get('cats');
    const seedsParam = searchParams.get('seeds');
    const cursor = searchParams.get('cursor');
    const mode = searchParams.get('mode') as FeedMode | null;

    const categories = catsParam ? catsParam.split(',') : [];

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

    // NEW: Check if using feed mode (new/relevant/smart)
    if (mode && ['new', 'relevant', 'smart'].includes(mode) && user) {
      return await getFeedModeResponse(mode, user.id, supabase, excludedPaperIds);
    }

    // Decode seeds if provided
    let seedIds: string[] = [];
    if (seedsParam) {
      try {
        const decoded = Buffer.from(seedsParam, 'base64url').toString('utf-8');
        seedIds = JSON.parse(decoded);
      } catch (e) {
        console.error('Error decoding seeds:', e);
      }
    }

    // If seeds provided, fetch them and rank by similarity
    if (seedIds.length > 0) {
      // Fetch seed papers from DB
      const { data: seedPapers } = await supabase
        .from('papers')
        .select('*')
        .in('id', seedIds);

      const seeds = (seedPapers || []).map(p => ({
        id: p.id,
        version: p.version,
        title: p.title,
        abstract: p.abstract,
        authors: p.authors,
        categories: p.categories,
        published_at: p.published_at,
        pdf_url: p.pdf_url,
        abs_url: p.abs_url,
        code_url: p.code_url,
      }));

      if (seeds.length === 0) {
        return NextResponse.json({ items: [], nextCursor: null });
      }

      // Build candidates from overlapping categories
      const seedCats = Array.from(new Set(seeds.flatMap(s => s.categories)));
      const candidatesFromArxiv = await fetchRecentByCategories(
        seedCats.length > 0 ? seedCats : ['cs.AI', 'cs.LG'],
        100,
        14
      );

      // Filter out already-saved papers
      const filteredCandidates = candidatesFromArxiv.filter(
        paper => !excludedPaperIds.has(paper.id)
      );

      // Rank by seeds
      const ranked = rankBySeeds(seeds, filteredCandidates);
      const deduplicated = deduplicatePapers(ranked);
      const items = deduplicated.slice(0, 20);

      return NextResponse.json({
        items,
        nextCursor: null,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      });
    }

    // Category-based browse
    if (categories.length > 0) {
      const papers = await fetchRecentByCategories(categories, 100, 14);
      const filteredPapers = papers.filter(
        paper => !excludedPaperIds.has(paper.id)
      );
      const deduplicated = deduplicatePapers(filteredPapers);
      const items = deduplicated.slice(0, 20);

      return NextResponse.json({
        items,
        nextCursor: null,
      }, {
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        },
      });
    }

    // Default: recent AI/ML papers
    const papers = await fetchRecentByCategories(['cs.AI', 'cs.LG'], 50, 7);
    const filteredPapers = papers.filter(
      paper => !excludedPaperIds.has(paper.id)
    );
    const deduplicated = deduplicatePapers(filteredPapers);
    const items = deduplicated.slice(0, 20);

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
  excludedPaperIds: Set<string>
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
    console.log(`[Feed Mode] No slate found for user ${userId}, mode ${mode}, falling back to live generation`);

    // Fallback: generate on-the-fly (this should rarely happen)
    return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds);
  }

  // Filter out papers user has interacted with since slate generation
  const filteredPaperIds = slate.paper_ids.filter(
    (paperId: string) => !excludedPaperIds.has(paperId)
  );

  if (filteredPaperIds.length === 0) {
    console.log(`[Feed Mode] All slate papers filtered out, generating live`);
    return await generateFeedModeLive(mode, userId, supabase, excludedPaperIds);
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
  const orderedPapers = filteredPaperIds
    .slice(0, 20)
    .map((id: string) => paperMap.get(id))
    .filter(Boolean);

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
 * Triggers on-demand slate generation in the background
 */
async function generateFeedModeLive(
  mode: FeedMode,
  userId: string,
  supabase: any,
  excludedPaperIds: Set<string>
): Promise<NextResponse> {
  console.log(`[On-Demand Generation] Generating slate for user ${userId}, mode ${mode}`);

  const today = new Date().toISOString().split('T')[0];

  try {
    // Generate and store slates for this user (non-blocking)
    // Don't await - let it run in the background to avoid timeout
    generateAndStoreSlates(userId, today, supabase, excludedPaperIds).catch(error => {
      console.error(`[On-Demand Generation] Background generation failed for user ${userId}:`, error);
    });

    // Meanwhile, return a quick fallback response
    // Get recent papers from popular categories
    const { data: papers } = await supabase
      .from('papers')
      .select('*')
      .gte('published_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .order('published_at', { ascending: false })
      .limit(20);

    const filtered = (papers || []).filter((p: any) => !excludedPaperIds.has(p.id));

    return NextResponse.json({
      items: filtered,
      nextCursor: null,
      mode,
      fallback: true,
      message: 'Generating personalized recommendations in background. Refresh in a few moments for better results.',
    }, {
      headers: {
        'Cache-Control': 'private, s-maxage=10', // Short cache since slate will be ready soon
      },
    });
  } catch (error) {
    console.error('[On-Demand Generation] Error:', error);

    // Still return fallback papers even if generation fails
    const { data: papers } = await supabase
      .from('papers')
      .select('*')
      .gte('published_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .order('published_at', { ascending: false })
      .limit(20);

    const filtered = (papers || []).filter((p: any) => !excludedPaperIds.has(p.id));

    return NextResponse.json({
      items: filtered,
      nextCursor: null,
      mode,
      fallback: true,
    }, {
      headers: {
        'Cache-Control': 'private, s-maxage=30',
      },
    });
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
