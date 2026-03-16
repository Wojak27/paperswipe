import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Cleanup Orphaned Works Cron Job
 *
 * Deletes works that no user has meaningfully engaged with:
 * - No hot/bookmark interaction
 * - Not in any project
 * - No notes, reading progress, or PDF annotations
 *
 * Runs daily at 3 AM UTC. Processes a single batch (5000) per invocation
 * to stay well within Vercel function timeouts. Over successive days,
 * all orphans will be cleaned up.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Cleanup Works] Starting...');
  const startTime = Date.now();

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // Loop in batches until all orphans are cleaned or we approach the timeout
    const MAX_DURATION_MS = 50_000; // Stay under 60s Vercel timeout
    let totalDeleted = 0;
    let batches = 0;

    while (Date.now() - startTime < MAX_DURATION_MS) {
      const { data, error } = await supabase.rpc('cleanup_orphaned_works', { batch_size: 2000 });
      if (error) throw error;

      const deleted = (data as number) || 0;
      totalDeleted += deleted;
      batches++;

      console.log(`[Cleanup Works] Batch ${batches}: deleted ${deleted} (total: ${totalDeleted})`);

      if (deleted === 0) break;
    }

    console.log(`[Cleanup Works] Done: ${totalDeleted} in ${batches} batches (${Date.now() - startTime}ms)`);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      deleted: totalDeleted,
      batches,
      duration_ms: Date.now() - startTime,
    });
  } catch (error) {
    console.error('[Cleanup Works] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
