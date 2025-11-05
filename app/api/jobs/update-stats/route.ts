import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Stats Update Cron Job
 *
 * Runs every 6 hours to update:
 * 1. paper_stats: Aggregate hot/bookmark/skip counts + popularity scores
 * 2. paper_cooccurrence: Co-occurrence matrix for collaborative filtering
 *
 * Vercel cron: Protected by CRON_SECRET header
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

    // Update paper_stats
    await updatePaperStats(supabase);

    // Update paper_cooccurrence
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
 * Update paper_stats table with aggregated interaction counts and popularity scores
 */
async function updatePaperStats(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating paper_stats...');

  // Aggregate interactions per paper
  const { data: aggregates, error } = await supabase.rpc('aggregate_paper_stats');

  if (error) {
    // If RPC doesn't exist, do it manually
    console.log('[Stats Update] Using manual aggregation');

    const { data: interactions } = await supabase
      .from('interactions')
      .select('paper_id, action, created_at')
      .order('paper_id');

    if (!interactions || interactions.length === 0) {
      console.log('[Stats Update] No interactions to aggregate');
      return;
    }

    // Group by paper_id
    const statsByPaper = new Map<string, {
      hotCount: number;
      bookmarkCount: number;
      skipCount: number;
      lastHotAt: string | null;
    }>();

    interactions.forEach((interaction: any) => {
      const paperId = interaction.paper_id;
      if (!statsByPaper.has(paperId)) {
        statsByPaper.set(paperId, {
          hotCount: 0,
          bookmarkCount: 0,
          skipCount: 0,
          lastHotAt: null,
        });
      }

      const stats = statsByPaper.get(paperId)!;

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
    const updates = Array.from(statsByPaper.entries()).map(([paperId, stats]) => {
      // Time-decay: exp(-days_since_last_hot / 2)
      const daysSinceLastHot = stats.lastHotAt
        ? (now - new Date(stats.lastHotAt).getTime()) / (1000 * 60 * 60 * 24)
        : 999;

      const recencyDecay = Math.exp(-daysSinceLastHot / 2);
      const popularityScore = (stats.hotCount * 2 + stats.bookmarkCount) * recencyDecay;

      return {
        paper_id: paperId,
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
        .from('paper_stats')
        .upsert(batch, { onConflict: 'paper_id' });

      if (upsertError) {
        console.error('[Stats Update] Error upserting batch:', upsertError);
      }
    }

    console.log(`[Stats Update] Updated ${updates.length} paper stats`);
  } else {
    // RPC function exists
    console.log('[Stats Update] Used RPC function for aggregation');
  }
}

/**
 * Update paper_cooccurrence table for collaborative filtering
 */
async function updateCooccurrence(supabase: any): Promise<void> {
  console.log('[Stats Update] Updating paper_cooccurrence...');

  // Get all users who have hot/bookmarked papers
  const { data: interactions, error } = await supabase
    .from('interactions')
    .select('user_id, paper_id, action')
    .in('action', ['hot', 'bookmark'])
    .order('user_id');

  if (error || !interactions || interactions.length === 0) {
    console.log('[Stats Update] No interactions for cooccurrence');
    return;
  }

  // Group by user
  const papersByUser = new Map<string, Set<string>>();
  const hotsByUser = new Map<string, Set<string>>();
  const bookmarksByUser = new Map<string, Set<string>>();

  interactions.forEach((interaction: any) => {
    const userId = interaction.user_id;

    if (!papersByUser.has(userId)) {
      papersByUser.set(userId, new Set());
      hotsByUser.set(userId, new Set());
      bookmarksByUser.set(userId, new Set());
    }

    papersByUser.get(userId)!.add(interaction.paper_id);

    if (interaction.action === 'hot') {
      hotsByUser.get(userId)!.add(interaction.paper_id);
    } else if (interaction.action === 'bookmark') {
      bookmarksByUser.get(userId)!.add(interaction.paper_id);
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

  papersByUser.forEach((papers, userId) => {
    const paperArray = Array.from(papers);

    // For each pair of papers this user interacted with
    for (let i = 0; i < paperArray.length; i++) {
      for (let j = i + 1; j < paperArray.length; j++) {
        const paperA = paperArray[i];
        const paperB = paperArray[j];
        const key = getPairKey(paperA, paperB);

        if (!cooccurrence.has(key)) {
          cooccurrence.set(key, { coHotCount: 0, coBookmarkCount: 0 });
        }

        const stats = cooccurrence.get(key)!;

        // Check if both were hot
        if (hotsByUser.get(userId)!.has(paperA) && hotsByUser.get(userId)!.has(paperB)) {
          stats.coHotCount++;
        }

        // Check if both were bookmarked
        if (bookmarksByUser.get(userId)!.has(paperA) && bookmarksByUser.get(userId)!.has(paperB)) {
          stats.coBookmarkCount++;
        }
      }
    }
  });

  // Convert to upsert format
  const updates = Array.from(cooccurrence.entries()).map(([key, stats]) => {
    const [paperA, paperB] = key.split('|||');
    const score = stats.coHotCount * 2 + stats.coBookmarkCount;

    return {
      paper_a: paperA < paperB ? paperA : paperB,
      paper_b: paperA < paperB ? paperB : paperA,
      co_hot_count: stats.coHotCount,
      co_bookmark_count: stats.coBookmarkCount,
      score,
      updated_at: new Date().toISOString(),
    };
  });

  // Filter to only meaningful cooccurrences (score >= 2)
  const filtered = updates.filter(u => u.score >= 2);

  console.log(`[Stats Update] Found ${filtered.length} paper pairs with cooccurrence >= 2`);

  // Batch upsert
  const batchSize = 500;
  for (let i = 0; i < filtered.length; i += batchSize) {
    const batch = filtered.slice(i, i + batchSize);
    const { error: upsertError } = await supabase
      .from('paper_cooccurrence')
      .upsert(batch, { onConflict: 'paper_a,paper_b' });

    if (upsertError) {
      console.error('[Stats Update] Error upserting cooccurrence batch:', upsertError);
    }
  }

  console.log(`[Stats Update] Updated ${filtered.length} cooccurrence pairs`);
}
