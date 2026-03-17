import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Cleanup All Orphans Cron Job
 *
 * Phase 1: Delete orphaned works (no hot/bookmark, not in projects, no notes/annotations)
 * Phase 2: Delete orphaned entities (authors, sources, institutions, topics, etc.)
 *
 * Runs daily at 3 AM UTC. Loops in batches within a 50s timeout.
 * Vercel cron: Protected by CRON_SECRET header
 */

const ENTITY_CLEANUPS = [
  'cleanup_orphaned_works',
  'cleanup_orphaned_authors',
  'cleanup_orphaned_sources',
  'cleanup_orphaned_institutions',
  'cleanup_orphaned_topics',
  'cleanup_orphaned_keywords',
  'cleanup_orphaned_concepts',
  'cleanup_orphaned_funders',
  'cleanup_orphaned_awards',
  'cleanup_orphaned_subfields',
  'cleanup_orphaned_fields',
  'cleanup_orphaned_domains',
] as const;

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Cleanup] Starting...');
  const startTime = Date.now();

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    const MAX_DURATION_MS = 50_000; // Stay under 60s Vercel timeout
    const results: Record<string, number> = {};

    for (const fn of ENTITY_CLEANUPS) {
      if (Date.now() - startTime > MAX_DURATION_MS) {
        console.log(`[Cleanup] Timeout approaching, stopping at ${fn}`);
        break;
      }

      let entityTotal = 0;
      let batches = 0;

      // Loop batches for this entity until done or timeout
      while (Date.now() - startTime < MAX_DURATION_MS) {
        const { data, error } = await supabase.rpc(fn, { batch_size: 2000 });
        if (error) throw error;

        const deleted = (data as number) || 0;
        entityTotal += deleted;
        batches++;

        if (deleted > 0) {
          console.log(`[Cleanup] ${fn} batch ${batches}: ${deleted} (total: ${entityTotal})`);
        }

        if (deleted === 0) break;
      }

      results[fn.replace('cleanup_orphaned_', '')] = entityTotal;
      if (entityTotal > 0) {
        console.log(`[Cleanup] ${fn}: deleted ${entityTotal} in ${batches} batches`);
      }
    }

    const totalDeleted = Object.values(results).reduce((a, b) => a + b, 0);
    console.log(`[Cleanup] Done: ${totalDeleted} total (${Date.now() - startTime}ms)`, results);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      deleted: results,
      total: totalDeleted,
      duration_ms: Date.now() - startTime,
    });
  } catch (error) {
    console.error('[Cleanup] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
