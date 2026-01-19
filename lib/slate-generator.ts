/**
 * Slate Generation Service
 *
 * Shared logic for generating personalized paper recommendation slates.
 * Used by both:
 * - Daily cron job (/api/jobs/generate-slates)
 * - On-demand generation when user has no slate
 */

import { rankNewMode, rankRelevantMode, rankSmartMode, interleaveExploration } from '@/lib/ranking';
import { getExplorationPapers, getUserExplorationWeight } from '@/lib/exploration';
import { getVectorSearchService } from '@/lib/vectorSearch';
import { getAlertPapersForUser, markAlertPapersAsPresented } from '@/lib/alert-papers';

const SLATE_SIZE = 100; // Papers per slate
const MAX_ALERT_PAPERS_PER_SLATE = 20; // Max alert papers to inject per slate
const NEW_MODE_DAYS = 7; // Last 7 days (was 2, but ArXiv doesn't always have fresh papers)
const RELEVANT_MODE_DAYS = 30; // Last 30 days

export interface SlateGenerationResult {
  new: string[];
  relevant: string[];
  smart?: string[];
}

/**
 * Generate slates for a single user across all modes
 * Returns paper IDs for each mode but does NOT store them in database
 */
export async function generateSlatesForUser(
  userId: string,
  supabase: any,
  excludePaperIds?: Set<string>
): Promise<SlateGenerationResult> {
  // If no exclusions provided, get today's interactions
  let excludeSet = excludePaperIds;
  if (!excludeSet) {
    const today = new Date().toISOString().split('T')[0];
    const { data: todayInteractions } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', userId)
      .gte('created_at', new Date(today).toISOString());

    excludeSet = new Set<string>(
      (todayInteractions || []).map((i: any) => i.paper_id)
    );
  }

  // Get alert papers for this user (these have priority)
  const alertPapers = await getAlertPapersForUser(userId, MAX_ALERT_PAPERS_PER_SLATE);
  const alertPaperIds = alertPapers.map(ap => ap.paper_id);

  // Add alert papers to exclusion set so they don't appear in regular recommendations
  alertPaperIds.forEach(id => excludeSet.add(id));

  // Get user's profile for tier checking
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', userId)
    .single();

  const isPro = profile?.subscription_tier === 'pro' || profile?.subscription_tier === 'lifetime';

  // Generate slates for each mode
  const newSlate = await generateNewModeSlate(userId, excludeSet, supabase);
  const relevantSlate = await generateRelevantModeSlate(userId, excludeSet, supabase);
  const smartSlate = isPro
    ? await generateSmartModeSlate(userId, excludeSet, supabase)
    : undefined; // Smart mode is Pro-only

  // Inject alert papers at the beginning of each slate
  // Alert papers appear first because they're explicitly requested by user
  const newWithAlerts = [...alertPaperIds, ...newSlate].slice(0, SLATE_SIZE);
  const relevantWithAlerts = [...alertPaperIds, ...relevantSlate].slice(0, SLATE_SIZE);
  const smartWithAlerts = smartSlate
    ? [...alertPaperIds, ...smartSlate].slice(0, SLATE_SIZE)
    : undefined;

  // Mark alert papers as presented (they're now in the slate)
  if (alertPaperIds.length > 0) {
    await markAlertPapersAsPresented(userId, alertPaperIds);
  }

  return {
    new: newWithAlerts,
    relevant: relevantWithAlerts,
    smart: smartWithAlerts,
  };
}

/**
 * Generate and store slates for a user
 * Used by cron job and on-demand generation
 */
export async function generateAndStoreSlates(
  userId: string,
  date: string,
  supabase: any,
  excludePaperIds?: Set<string>
): Promise<void> {
  const slates = await generateSlatesForUser(userId, supabase, excludePaperIds);

  // Store slates in database
  const records = [
    {
      user_id: userId,
      date,
      mode: 'new',
      paper_ids: slates.new,
      created_at: new Date().toISOString(),
    },
    {
      user_id: userId,
      date,
      mode: 'relevant',
      paper_ids: slates.relevant,
      created_at: new Date().toISOString(),
    },
  ];

  if (slates.smart) {
    records.push({
      user_id: userId,
      date,
      mode: 'smart',
      paper_ids: slates.smart,
      created_at: new Date().toISOString(),
    });
  }

  await supabase.from('user_slates').upsert(records);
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

  // START: Endless Feed Relaxation
  if (filtered.length < SLATE_SIZE) {
    console.log(`[Slate Generator] New mode strict query returned only ${filtered.length} papers. Trying relaxed query...`);

    // Relaxation: Fetch papers from the last 90 days
    const relaxedCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

    // Simple fetch without extensive stats joining first for speed
    const { data: relaxedPapers } = await supabase
      .from('papers')
      .select('id, published_at') // Get minimal fields, stats will be empty/default
      .gte('published_at', relaxedCutoff)
      .order('published_at', { ascending: false })
      .limit(200);

    if (relaxedPapers && relaxedPapers.length > 0) {
      const existingIds = new Set(filtered.map(p => p.id));
      const additionalPapers = relaxedPapers
        .filter((p: any) => !excludePaperIds.has(p.id) && !existingIds.has(p.id))
        .map((p: any) => ({
          id: p.id,
          score: 0.1, // Low score for fallback
          // Default props
          hot_count: 0,
          bookmark_count: 0,
          skip_count: 0,
          popularity_score: 0
        }));

      filtered.push(...additionalPapers);
    }
  }
  // END: Endless Feed Relaxation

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

  // START: Endless Feed Relaxation (Relevant Mode)
  if (filtered.length < SLATE_SIZE) {
    console.log(`[Slate Generator] Relevant mode strict query returned only ${filtered.length} papers. Trying relaxed query...`);

    // Fallback: Just get any papers with matching categories from all time
    // We limit to 200 to give enough candidates
    const { data: relaxedPapers } = await supabase
      .from('papers')
      .select('id, categories, published_at')
      .overlaps('categories', Array.from(userCategories))
      .order('published_at', { ascending: false })
      .limit(200);

    if (relaxedPapers && relaxedPapers.length > 0) {
      const existingIds = new Set(filtered.map(p => p.id));
      const additionalPapers = relaxedPapers
        .filter((p: any) => !excludePaperIds.has(p.id) && !existingIds.has(p.id))
        .map((p: any) => ({
          id: p.id,
          score: 0.5 // Default mid-score so they appear after highly relevant ones
        }));

      filtered.push(...additionalPapers);
    }
  }
  // END: Endless Feed Relaxation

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
