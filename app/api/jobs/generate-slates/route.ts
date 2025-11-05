import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { rankNewMode, rankRelevantMode, rankSmartMode, interleaveExploration } from '@/lib/ranking';
import { getExplorationPapers, getUserExplorationWeight } from '@/lib/exploration';
import { getVectorSearchService } from '@/lib/vectorSearch';

/**
 * Daily Slate Generation Cron Job
 *
 * Runs daily to pre-compute personalized feeds for all users.
 * Generates slates for three modes: new, relevant, smart.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */

const SLATE_SIZE = 100; // Papers per slate
const NEW_MODE_DAYS = 2; // Last 48 hours
const RELEVANT_MODE_DAYS = 30; // Last 30 days

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = await createClient();
  const today = new Date().toISOString().split('T')[0];

  console.log(`[Slate Generation] Starting for date: ${today}`);

  try {
    // Get all active users (those who have interacted in last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const { data: activeUsers, error: usersError } = await supabase
      .from('interactions')
      .select('user_id')
      .gte('created_at', thirtyDaysAgo)
      .order('user_id');

    if (usersError) {
      console.error('[Slate Generation] Error fetching users:', usersError);
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    // Get unique user IDs
    const uniqueUserIds = [...new Set(activeUsers.map(u => u.user_id))];
    console.log(`[Slate Generation] Processing ${uniqueUserIds.length} active users`);

    let successCount = 0;
    let errorCount = 0;

    // Process users in batches to avoid memory issues
    const batchSize = 10;
    for (let i = 0; i < uniqueUserIds.length; i += batchSize) {
      const batch = uniqueUserIds.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (userId) => {
          try {
            await generateSlatesForUser(userId, today, supabase);
            successCount++;
          } catch (error) {
            console.error(`[Slate Generation] Error for user ${userId}:`, error);
            errorCount++;
          }
        })
      );

      // Log progress
      if ((i + batchSize) % 100 === 0) {
        console.log(`[Slate Generation] Processed ${Math.min(i + batchSize, uniqueUserIds.length)}/${uniqueUserIds.length} users`);
      }
    }

    console.log(`[Slate Generation] Complete. Success: ${successCount}, Errors: ${errorCount}`);

    return NextResponse.json({
      success: true,
      date: today,
      usersProcessed: successCount,
      errors: errorCount,
    });
  } catch (error) {
    console.error('[Slate Generation] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}

/**
 * Generate slates for a single user across all modes
 */
async function generateSlatesForUser(
  userId: string,
  date: string,
  supabase: any
): Promise<void> {
  // Get papers user has interacted with today (to exclude)
  const { data: todayInteractions } = await supabase
    .from('interactions')
    .select('paper_id')
    .eq('user_id', userId)
    .gte('created_at', new Date(date).toISOString());

  const excludePaperIds = new Set<string>(
    (todayInteractions || []).map((i: any) => i.paper_id)
  );

  // Get user's profile for tier checking
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', userId)
    .single();

  const isPro = profile?.subscription_tier === 'pro';

  // Generate slates for each mode
  const newSlate = await generateNewModeSlate(userId, excludePaperIds, supabase);
  const relevantSlate = await generateRelevantModeSlate(userId, excludePaperIds, supabase);
  const smartSlate = isPro
    ? await generateSmartModeSlate(userId, excludePaperIds, supabase)
    : []; // Smart mode is Pro-only

  // Store slates in database
  await supabase.from('user_slates').upsert([
    {
      user_id: userId,
      date,
      mode: 'new',
      paper_ids: newSlate,
      created_at: new Date().toISOString(),
    },
    {
      user_id: userId,
      date,
      mode: 'relevant',
      paper_ids: relevantSlate,
      created_at: new Date().toISOString(),
    },
    ...(isPro ? [{
      user_id: userId,
      date,
      mode: 'smart',
      paper_ids: smartSlate,
      created_at: new Date().toISOString(),
    }] : []),
  ]);
}

/**
 * Generate NEW mode slate: trending papers from last 48h
 */
async function generateNewModeSlate(
  userId: string,
  excludePaperIds: Set<string>,
  supabase: any
): Promise<string[]> {
  const cutoffDate = new Date(Date.now() - NEW_MODE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  // Get recent papers with stats
  const { data: papers } = await supabase
    .from('papers')
    .select(`
      id,
      title,
      abstract,
      authors,
      categories,
      published_at,
      paper_stats!left (
        hot_count,
        bookmark_count,
        skip_count,
        last_hot_at,
        popularity_score
      )
    `)
    .gte('published_at', cutoffDate)
    .order('published_at', { ascending: false })
    .limit(500);

  if (!papers || papers.length === 0) {
    return [];
  }

  // Flatten stats
  const papersWithStats = papers.map((p: any) => ({
    ...p,
    hot_count: p.paper_stats?.[0]?.hot_count || 0,
    bookmark_count: p.paper_stats?.[0]?.bookmark_count || 0,
    skip_count: p.paper_stats?.[0]?.skip_count || 0,
    last_hot_at: p.paper_stats?.[0]?.last_hot_at,
    popularity_score: p.paper_stats?.[0]?.popularity_score || 0,
  }));

  // Rank using time-decay popularity
  const ranked = rankNewMode(papersWithStats);

  // Filter out excluded papers
  const filtered = ranked.filter(p => !excludePaperIds.has(p.id));

  // Get exploration papers
  const explorationWeight = await getUserExplorationWeight(userId);
  const explorationPapers = await getExplorationPapers(
    userId,
    Math.floor(SLATE_SIZE * explorationWeight),
    Array.from(excludePaperIds)
  );

  // Convert exploration papers to RankedPaper format
  const rankedExploration = explorationPapers.map(p => ({
    ...p,
    score: 0, // Exploration papers don't need scores
  }));

  // Interleave exploration papers
  const final = interleaveExploration(
    filtered.slice(0, SLATE_SIZE),
    rankedExploration,
    explorationWeight
  );

  return final.slice(0, SLATE_SIZE).map(p => p.id);
}

/**
 * Generate RELEVANT mode slate: personalized text-based ranking
 */
async function generateRelevantModeSlate(
  userId: string,
  excludePaperIds: Set<string>,
  supabase: any
): Promise<string[]> {
  const cutoffDate = new Date(Date.now() - RELEVANT_MODE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  // Get user's interests (categories and authors from past interactions)
  const { data: userInteractions } = await supabase
    .from('interactions')
    .select('paper_id')
    .eq('user_id', userId)
    .in('action', ['hot', 'bookmark'])
    .limit(50);

  if (!userInteractions || userInteractions.length === 0) {
    // New user: fall back to NEW mode
    return generateNewModeSlate(userId, excludePaperIds, supabase);
  }

  const { data: userPapers } = await supabase
    .from('papers')
    .select('categories, authors')
    .in('id', userInteractions.map((i: any) => i.paper_id));

  const userCategories = new Set<string>();
  const userAuthors = new Set<string>();

  (userPapers || []).forEach((p: any) => {
    p.categories.forEach((cat: string) => userCategories.add(cat));
    p.authors.forEach((auth: string) => userAuthors.add(auth));
  });

  // Build text search query from user's papers
  const { data: userPaperTitles } = await supabase
    .from('papers')
    .select('title, abstract')
    .in('id', userInteractions.map((i: any) => i.paper_id))
    .limit(10);

  const searchTerms = (userPaperTitles || [])
    .flatMap((p: any) => [p.title, p.abstract])
    .filter(Boolean)
    .join(' ')
    .split(/\s+/)
    .filter((word: string) => word.length > 4)
    .slice(0, 20)
    .join(' & ');

  // Search papers using full-text search
  const { data: candidatePapers } = await supabase
    .rpc('search_papers_with_rank', {
      search_query: searchTerms,
      min_date: cutoffDate,
      result_limit: 500,
    })
    .select('*');

  if (!candidatePapers || candidatePapers.length === 0) {
    // Fallback: get papers from user's categories
    const { data: categoryPapers } = await supabase
      .from('papers')
      .select('id, title, abstract, authors, categories, published_at')
      .overlaps('categories', Array.from(userCategories))
      .gte('published_at', cutoffDate)
      .order('published_at', { ascending: false })
      .limit(500);

    return (categoryPapers || [])
      .filter((p: any) => !excludePaperIds.has(p.id))
      .slice(0, SLATE_SIZE)
      .map((p: any) => p.id);
  }

  // Create map of ts_rank scores
  const tsRanks = new Map<string, number>();
  candidatePapers.forEach((p: any) => {
    tsRanks.set(p.id, p.rank || 0);
  });

  // Rank using text similarity + metadata
  const ranked = rankRelevantMode(
    candidatePapers,
    Array.from(userCategories),
    Array.from(userAuthors),
    tsRanks
  );

  // Filter and add exploration
  const filtered = ranked.filter(p => !excludePaperIds.has(p.id));

  const explorationWeight = await getUserExplorationWeight(userId);
  const explorationPapers = await getExplorationPapers(
    userId,
    Math.floor(SLATE_SIZE * explorationWeight),
    Array.from(excludePaperIds)
  );

  const rankedExploration = explorationPapers.map(p => ({ ...p, score: 0 }));

  const final = interleaveExploration(
    filtered.slice(0, SLATE_SIZE),
    rankedExploration,
    explorationWeight
  );

  return final.slice(0, SLATE_SIZE).map(p => p.id);
}

/**
 * Generate SMART mode slate: AI-powered vector search (Pro only)
 */
async function generateSmartModeSlate(
  userId: string,
  excludePaperIds: Set<string>,
  supabase: any
): Promise<string[]> {
  try {
    const vectorSearch = getVectorSearchService();

    // Find papers similar to user's saved papers
    const similarPaperIds = await vectorSearch.searchSimilarPapers(
      userId,
      SLATE_SIZE * 2, // Get more for filtering
      Array.from(excludePaperIds)
    );

    if (similarPaperIds.length === 0) {
      // No embeddings yet, fall back to RELEVANT mode
      return generateRelevantModeSlate(userId, excludePaperIds, supabase);
    }

    // Get full paper data
    const { data: papers } = await supabase
      .from('papers')
      .select('id, title, abstract, authors, categories, published_at')
      .in('id', similarPaperIds);

    if (!papers || papers.length === 0) {
      return [];
    }

    // Get user's categories for category boost
    const { data: userInteractions } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', userId)
      .in('action', ['hot', 'bookmark'])
      .limit(20);

    const { data: userPapers } = await supabase
      .from('papers')
      .select('categories')
      .in('id', (userInteractions || []).map((i: any) => i.paper_id));

    const userCategories = new Set<string>();
    (userPapers || []).forEach((p: any) => {
      p.categories.forEach((cat: string) => userCategories.add(cat));
    });

    // Create vector scores map (preserved order = similarity score)
    const vectorScores = new Map<string, number>();
    similarPaperIds.forEach((id, index) => {
      vectorScores.set(id, 1 - index / similarPaperIds.length);
    });

    // Rank using vector similarity + category boost
    const ranked = rankSmartMode(papers, vectorScores, Array.from(userCategories));

    // Add exploration
    const explorationWeight = await getUserExplorationWeight(userId);
    const explorationPapers = await getExplorationPapers(
      userId,
      Math.floor(SLATE_SIZE * explorationWeight),
      Array.from(excludePaperIds)
    );

    const rankedExploration = explorationPapers.map(p => ({ ...p, score: 0 }));

    const final = interleaveExploration(
      ranked.slice(0, SLATE_SIZE),
      rankedExploration,
      explorationWeight
    );

    return final.slice(0, SLATE_SIZE).map(p => p.id);
  } catch (error) {
    console.error(`[Smart Mode] Error for user ${userId}:`, error);
    // Fallback to RELEVANT mode
    return generateRelevantModeSlate(userId, excludePaperIds, supabase);
  }
}

// Need to create the search_papers_with_rank function in migration
// For now, we'll use a simpler approach with ts_rank
