import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Stats Update Cron Job
 *
 * Runs every 6 hours to update:
 * 1. work_stats: Aggregate hot/bookmark/skip counts + popularity scores + time-bucketed stats
 * 2. work_cooccurrence: Co-occurrence matrix for collaborative filtering
 * 3. author_leaderboard_stats: Author rankings by saves
 *
 * Vercel cron: Protected by CRON_SECRET header
 *
 * NOTE: Uses work_interactions and works tables (not legacy interactions/papers)
 */

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Stats Update] Starting...');

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // Update work_stats (including time-bucketed stats)
    await updateWorkStats(supabase);

    // Update primary_field_id for category filtering
    await updatePrimaryFields(supabase);

    // Update author leaderboard stats
    await updateAuthorLeaderboard(supabase);

    // Update work_cooccurrence
    await updateCooccurrence(supabase);

    console.log('[Stats Update] Complete');

    // Get counts for verification
    const { count: statsCount } = await supabase
      .from('work_stats')
      .select('*', { count: 'exact', head: true });

    const { count: interactionsCount } = await supabase
      .from('work_interactions')
      .select('*', { count: 'exact', head: true });

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      counts: {
        work_interactions: interactionsCount,
        work_stats: statsCount,
      },
    });
  } catch (error) {
    console.error('[Stats Update] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}

/**
 * Update work_stats table with aggregated interaction counts, popularity scores, and time-bucketed stats
 */
async function updateWorkStats(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating work_stats...');

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const { data: interactions, error: fetchError } = await supabase
    .from('work_interactions')
    .select('work_id, action, created_at')
    .order('work_id');

  if (fetchError) {
    console.error('[Stats Update] Error fetching interactions:', fetchError);
    return;
  }

  if (!interactions || interactions.length === 0) {
    console.log('[Stats Update] No interactions to aggregate');
    return;
  }

  console.log(`[Stats Update] Found ${interactions.length} interactions to process`);

  // Group by work_id with time-bucketed counts
  const statsByWork = new Map<string, {
    hotCount: number;
    bookmarkCount: number;
    skipCount: number;
    lastHotAt: string | null;
    weeklyHotCount: number;
    weeklyBookmarkCount: number;
    weeklySkipCount: number;
    monthlyHotCount: number;
    monthlyBookmarkCount: number;
    monthlySkipCount: number;
    prevWeekPositiveCount: number; // 7-14 days ago
  }>();

  interactions.forEach((interaction: any) => {
    const workId = interaction.work_id;
    const createdAt = new Date(interaction.created_at);

    if (!statsByWork.has(workId)) {
      statsByWork.set(workId, {
        hotCount: 0,
        bookmarkCount: 0,
        skipCount: 0,
        lastHotAt: null,
        weeklyHotCount: 0,
        weeklyBookmarkCount: 0,
        weeklySkipCount: 0,
        monthlyHotCount: 0,
        monthlyBookmarkCount: 0,
        monthlySkipCount: 0,
        prevWeekPositiveCount: 0,
      });
    }

    const stats = statsByWork.get(workId)!;
    const isWithinWeek = createdAt >= weekAgo;
    const isWithinMonth = createdAt >= monthAgo;
    const isPrevWeek = createdAt >= twoWeeksAgo && createdAt < weekAgo;

    if (interaction.action === 'hot') {
      stats.hotCount++;
      if (!stats.lastHotAt || interaction.created_at > stats.lastHotAt) {
        stats.lastHotAt = interaction.created_at;
      }
      if (isWithinWeek) stats.weeklyHotCount++;
      if (isWithinMonth) stats.monthlyHotCount++;
      if (isPrevWeek) stats.prevWeekPositiveCount++;
    } else if (interaction.action === 'bookmark') {
      stats.bookmarkCount++;
      if (isWithinWeek) stats.weeklyBookmarkCount++;
      if (isWithinMonth) stats.monthlyBookmarkCount++;
      if (isPrevWeek) stats.prevWeekPositiveCount++;
    } else if (interaction.action === 'skip') {
      stats.skipCount++;
      if (isWithinWeek) stats.weeklySkipCount++;
      if (isWithinMonth) stats.monthlySkipCount++;
    }
  });

  // Calculate popularity scores and upsert
  const nowMs = now.getTime();
  const updates = Array.from(statsByWork.entries()).map(([workId, stats]) => {
    // Time-decay: exp(-days_since_last_hot / 2)
    const daysSinceLastHot = stats.lastHotAt
      ? (nowMs - new Date(stats.lastHotAt).getTime()) / (1000 * 60 * 60 * 24)
      : 999;

    // Clamp decay to avoid underflow for very old or never-hot papers
    const recencyDecay = daysSinceLastHot > 100 ? 0 : Math.exp(-daysSinceLastHot / 2);
    const popularityScore = (stats.hotCount * 2 + stats.bookmarkCount) * recencyDecay;

    return {
      work_id: workId,
      hot_count: stats.hotCount,
      bookmark_count: stats.bookmarkCount,
      skip_count: stats.skipCount,
      last_hot_at: stats.lastHotAt,
      popularity_score: popularityScore,
      weekly_hot_count: stats.weeklyHotCount,
      weekly_bookmark_count: stats.weeklyBookmarkCount,
      weekly_skip_count: stats.weeklySkipCount,
      monthly_hot_count: stats.monthlyHotCount,
      monthly_bookmark_count: stats.monthlyBookmarkCount,
      monthly_skip_count: stats.monthlySkipCount,
      prev_week_positive_count: stats.prevWeekPositiveCount,
      updated_at: now.toISOString(),
    };
  });

  // Batch upsert (500 at a time)
  const batchSize = 500;
  for (let i = 0; i < updates.length; i += batchSize) {
    const batch = updates.slice(i, i + batchSize);
    const { error: upsertError } = await supabase
      .from('work_stats')
      .upsert(batch, { onConflict: 'work_id' });

    if (upsertError) {
      console.error('[Stats Update] Error upserting batch:', upsertError);
      throw upsertError;
    }
  }

  console.log(`[Stats Update] Updated ${updates.length} work stats with time-bucketed data`);
}

/**
 * Update primary_field_id for category filtering
 * Derives from: work_topics (is_primary=true) -> topics -> subfields -> fields
 */
async function updatePrimaryFields(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating primary fields...');

  // Get works that have stats but no primary_field_id
  const { data: worksNeedingField } = await supabase
    .from('work_stats')
    .select('work_id')
    .is('primary_field_id', null)
    .limit(1000);

  if (!worksNeedingField || worksNeedingField.length === 0) {
    console.log('[Stats Update] No works need primary_field_id update');
    return;
  }

  const workIds = worksNeedingField.map((w: any) => w.work_id);

  // Get primary topics with their field hierarchy
  const { data: topicData } = await supabase
    .from('work_topics')
    .select(`
      work_id,
      topics!inner(
        subfield_id,
        subfields!inner(
          field_id
        )
      )
    `)
    .in('work_id', workIds)
    .eq('is_primary', true);

  if (!topicData || topicData.length === 0) {
    console.log('[Stats Update] No primary topics found for works');
    return;
  }

  // Build updates
  const updates = topicData
    .filter((t: any) => t.topics?.subfields?.field_id)
    .map((t: any) => ({
      work_id: t.work_id,
      primary_field_id: t.topics.subfields.field_id,
    }));

  // Batch update
  for (const update of updates) {
    await supabase
      .from('work_stats')
      .update({ primary_field_id: update.primary_field_id })
      .eq('work_id', update.work_id);
  }

  console.log(`[Stats Update] Updated ${updates.length} works with primary_field_id`);
}

/**
 * Update author_leaderboard_stats with aggregated save counts
 */
async function updateAuthorLeaderboard(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating author leaderboard...');

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // Get all hot/bookmark interactions with author info
  const { data: interactions } = await supabase
    .from('work_interactions')
    .select(`
      work_id,
      action,
      created_at,
      work_authors!inner(
        author_id,
        authors!inner(
          display_name
        )
      )
    `)
    .in('action', ['hot', 'bookmark']);

  if (!interactions || interactions.length === 0) {
    console.log('[Stats Update] No interactions for author leaderboard');
    return;
  }

  // Aggregate by author
  const authorStats = new Map<string, {
    displayName: string;
    totalSaves: number;
    weeklySaves: number;
    monthlySaves: number;
    papersWithSaves: Set<string>;
  }>();

  interactions.forEach((interaction: any) => {
    const createdAt = new Date(interaction.created_at);
    const isWithinWeek = createdAt >= weekAgo;
    const isWithinMonth = createdAt >= monthAgo;

    // Each interaction can have multiple authors
    const authors = interaction.work_authors || [];
    authors.forEach((wa: any) => {
      const authorId = wa.author_id;
      const displayName = wa.authors?.display_name || 'Unknown';

      if (!authorStats.has(authorId)) {
        authorStats.set(authorId, {
          displayName,
          totalSaves: 0,
          weeklySaves: 0,
          monthlySaves: 0,
          papersWithSaves: new Set(),
        });
      }

      const stats = authorStats.get(authorId)!;
      stats.totalSaves++;
      stats.papersWithSaves.add(interaction.work_id);
      if (isWithinWeek) stats.weeklySaves++;
      if (isWithinMonth) stats.monthlySaves++;
    });
  });

  // Convert to upsert format
  const updates = Array.from(authorStats.entries()).map(([authorId, stats]) => ({
    author_id: authorId,
    display_name: stats.displayName,
    total_saves: stats.totalSaves,
    total_papers_saved: stats.papersWithSaves.size,
    weekly_saves: stats.weeklySaves,
    monthly_saves: stats.monthlySaves,
    last_calculated_at: now.toISOString(),
  }));

  // Batch upsert
  const batchSize = 500;
  for (let i = 0; i < updates.length; i += batchSize) {
    const batch = updates.slice(i, i + batchSize);
    const { error: upsertError } = await supabase
      .from('author_leaderboard_stats')
      .upsert(batch, { onConflict: 'author_id' });

    if (upsertError) {
      console.error('[Stats Update] Error upserting author stats:', upsertError);
    }
  }

  console.log(`[Stats Update] Updated ${updates.length} author leaderboard entries`);
}

/**
 * Update work_cooccurrence table for collaborative filtering
 */
async function updateCooccurrence(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating work_cooccurrence...');

  // Get all users who have hot/bookmarked works
  const { data: interactions, error } = await supabase
    .from('work_interactions')
    .select('user_id, work_id, action')
    .in('action', ['hot', 'bookmark'])
    .order('user_id');

  if (error || !interactions || interactions.length === 0) {
    console.log('[Stats Update] No interactions for cooccurrence');
    return;
  }

  // Group by user
  const worksByUser = new Map<string, Set<string>>();
  const hotsByUser = new Map<string, Set<string>>();
  const bookmarksByUser = new Map<string, Set<string>>();

  interactions.forEach((interaction: any) => {
    const userId = interaction.user_id;

    if (!worksByUser.has(userId)) {
      worksByUser.set(userId, new Set());
      hotsByUser.set(userId, new Set());
      bookmarksByUser.set(userId, new Set());
    }

    worksByUser.get(userId)!.add(interaction.work_id);

    if (interaction.action === 'hot') {
      hotsByUser.get(userId)!.add(interaction.work_id);
    } else if (interaction.action === 'bookmark') {
      bookmarksByUser.get(userId)!.add(interaction.work_id);
    }
  });

  // Build cooccurrence matrix
  const cooccurrence = new Map<string, {
    coHotCount: number;
    coBookmarkCount: number;
  }>();

  function getPairKey(a: string, b: string): string {
    return a < b ? `${a}|||${b}` : `${b}|||${a}`;
  }

  worksByUser.forEach((works, userId) => {
    const workArray = Array.from(works);

    // For each pair of works this user interacted with
    for (let i = 0; i < workArray.length; i++) {
      for (let j = i + 1; j < workArray.length; j++) {
        const workA = workArray[i];
        const workB = workArray[j];
        const key = getPairKey(workA, workB);

        if (!cooccurrence.has(key)) {
          cooccurrence.set(key, { coHotCount: 0, coBookmarkCount: 0 });
        }

        const stats = cooccurrence.get(key)!;

        // Check if both were hot
        if (hotsByUser.get(userId)!.has(workA) && hotsByUser.get(userId)!.has(workB)) {
          stats.coHotCount++;
        }

        // Check if both were bookmarked
        if (bookmarksByUser.get(userId)!.has(workA) && bookmarksByUser.get(userId)!.has(workB)) {
          stats.coBookmarkCount++;
        }
      }
    }
  });

  // Convert to upsert format
  const updates = Array.from(cooccurrence.entries()).map(([key, stats]) => {
    const [workA, workB] = key.split('|||');
    const score = stats.coHotCount * 2 + stats.coBookmarkCount;

    return {
      work_a: workA < workB ? workA : workB,
      work_b: workA < workB ? workB : workA,
      co_hot_count: stats.coHotCount,
      co_bookmark_count: stats.coBookmarkCount,
      score,
      updated_at: new Date().toISOString(),
    };
  });

  // Filter to only meaningful cooccurrences (score >= 2)
  const filtered = updates.filter(u => u.score >= 2);

  console.log(`[Stats Update] Found ${filtered.length} work pairs with cooccurrence >= 2`);

  // Batch upsert
  const batchSize = 500;
  for (let i = 0; i < filtered.length; i += batchSize) {
    const batch = filtered.slice(i, i + batchSize);
    const { error: upsertError } = await supabase
      .from('work_cooccurrence')
      .upsert(batch, { onConflict: 'work_a,work_b' });

    if (upsertError) {
      console.error('[Stats Update] Error upserting cooccurrence batch:', upsertError);
    }
  }

  console.log(`[Stats Update] Updated ${filtered.length} cooccurrence pairs`);
}
