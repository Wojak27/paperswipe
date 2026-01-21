import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Stats Update Cron Job
 *
 * Runs every 6 hours to update:
 * 1. work_stats: Aggregate hot/bookmark/skip counts + popularity scores
 * 2. work_cooccurrence: Co-occurrence matrix for collaborative filtering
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
    const supabase = await createClient();

    // Update work_stats
    await updateWorkStats(supabase);

    // Update work_cooccurrence
    await updateCooccurrence(supabase);

    console.log('[Stats Update] Complete');

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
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
 * Update work_stats table with aggregated interaction counts and popularity scores
 */
async function updateWorkStats(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating work_stats...');

  // Aggregate interactions per work
  const { data: aggregates, error } = await supabase.rpc('aggregate_work_stats');

  if (error) {
    // If RPC doesn't exist, do it manually
    console.log('[Stats Update] Using manual aggregation');

    const { data: interactions } = await supabase
      .from('work_interactions')
      .select('work_id, action, created_at')
      .order('work_id');

    if (!interactions || interactions.length === 0) {
      console.log('[Stats Update] No interactions to aggregate');
      return;
    }

    // Group by work_id
    const statsByWork = new Map<string, {
      hotCount: number;
      bookmarkCount: number;
      skipCount: number;
      lastHotAt: string | null;
    }>();

    interactions.forEach((interaction: any) => {
      const workId = interaction.work_id;
      if (!statsByWork.has(workId)) {
        statsByWork.set(workId, {
          hotCount: 0,
          bookmarkCount: 0,
          skipCount: 0,
          lastHotAt: null,
        });
      }

      const stats = statsByWork.get(workId)!;

      if (interaction.action === 'hot') {
        stats.hotCount++;
        if (!stats.lastHotAt || interaction.created_at > stats.lastHotAt) {
          stats.lastHotAt = interaction.created_at;
        }
      } else if (interaction.action === 'bookmark') {
        stats.bookmarkCount++;
      } else if (interaction.action === 'skip') {
        stats.skipCount++;
      }
    });

    // Calculate popularity scores and upsert
    const now = Date.now();
    const updates = Array.from(statsByWork.entries()).map(([workId, stats]) => {
      // Time-decay: exp(-days_since_last_hot / 2)
      const daysSinceLastHot = stats.lastHotAt
        ? (now - new Date(stats.lastHotAt).getTime()) / (1000 * 60 * 60 * 24)
        : 999;

      const recencyDecay = Math.exp(-daysSinceLastHot / 2);
      const popularityScore = (stats.hotCount * 2 + stats.bookmarkCount) * recencyDecay;

      return {
        work_id: workId,
        hot_count: stats.hotCount,
        bookmark_count: stats.bookmarkCount,
        skip_count: stats.skipCount,
        last_hot_at: stats.lastHotAt,
        popularity_score: popularityScore,
        updated_at: new Date().toISOString(),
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
      }
    }

    console.log(`[Stats Update] Updated ${updates.length} work stats`);
  } else {
    // RPC function exists
    console.log('[Stats Update] Used RPC function for aggregation');
  }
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
