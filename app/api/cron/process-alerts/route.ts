/**
 * Alert Processing Cron Job
 *
 * Runs daily at 6:30 AM UTC (after arXiv publishes at 6:00 AM)
 * Processes all active alerts and adds new matching papers to user feeds
 *
 * For each active alert:
 * 1. Execute search based on alert type
 * 2. Find papers published since last check
 * 3. Add to alert_papers and alert_feed_queue
 * 4. Deduplicate against papers user already saw
 *
 * Call this via cron service (Vercel Cron, GitHub Actions, etc.)
 * or manually: POST /api/cron/process-alerts
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  searchByKeyword,
  searchByAuthor,
  fetchRecentByCategories,
} from '@/lib/papers';

/**
 * POST /api/cron/process-alerts
 *
 * Headers should include:
 * - Authorization: Bearer <CRON_SECRET> (for security)
 */
export async function POST(request: NextRequest) {
  try {
    // Verify cron secret for security
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      console.warn('[Alert Cron] Unauthorized access attempt');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[Alert Cron] Starting alert processing job');

    const supabase = await createClient();
    const startTime = Date.now();
    let stats = {
      alertsProcessed: 0,
      papersDiscovered: 0,
      papersQueued: 0,
      errors: 0,
    };

    // Fetch all active alerts
    const { data: alerts, error: fetchError } = await supabase
      .from('scholar_alerts')
      .select('*')
      .eq('is_active', true)
      .order('last_checked_at', { ascending: true, nullsFirst: true }); // Process oldest first

    if (fetchError) {
      console.error('[Alert Cron] Error fetching alerts:', fetchError);
      return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
    }

    if (!alerts || alerts.length === 0) {
      console.log('[Alert Cron] No active alerts to process');
      return NextResponse.json({
        message: 'No active alerts',
        stats,
        duration: Date.now() - startTime
      });
    }

    console.log(`[Alert Cron] Processing ${alerts.length} active alerts`);

    // Process each alert
    for (const alert of alerts) {
      try {
        await processAlert(alert, supabase, stats);
        stats.alertsProcessed++;
      } catch (error) {
        console.error(`[Alert Cron] Error processing alert ${alert.id}:`, error);
        stats.errors++;

        // Update alert with error info (don't fail entire job)
        await supabase
          .from('scholar_alerts')
          .update({
            last_checked_at: new Date().toISOString(),
          })
          .eq('id', alert.id);
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[Alert Cron] Completed in ${duration}ms:`, stats);

    return NextResponse.json({
      message: 'Alert processing completed',
      stats,
      duration
    });

  } catch (error) {
    console.error('[Alert Cron] Fatal error:', error);
    return NextResponse.json(
      {
        error: 'Alert processing failed',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * Process a single alert
 */
async function processAlert(
  alert: any,
  supabase: any,
  stats: any
): Promise<void> {
  const { id: alertId, user_id, alert_type, config, last_checked_at } = alert;

  // Calculate date range for new papers
  const sinceDate = last_checked_at
    ? new Date(last_checked_at)
    : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // Default: 7 days ago

  console.log(`[Alert Cron] Processing ${alert_type} alert ${alertId} (user: ${user_id})`);

  let newPapers: any[] = [];

  // Execute search based on alert type
  switch (alert_type) {
    case 'keyword':
      newPapers = await searchByKeyword(
        config.query,
        config.categories,
        50, // Limit to 50 new papers per day
        0,
        sinceDate
      );
      break;

    case 'author':
      newPapers = await searchByAuthor(
        config.author_name,
        50,
        0
      );
      // Filter by date manually as searchByAuthor doesn't support sinceDate param
      newPapers = newPapers.filter(p => new Date(p.published_at) >= sinceDate);
      break;

    case 'category':
      newPapers = await fetchRecentByCategories(
        config.categories,
        50
      );
      // Filter by date
      newPapers = newPapers.filter(p => {
        const published = new Date(p.published_at);
        return published >= sinceDate;
      });
      break;

    case 'related_papers':
      // For related papers, check daily for new papers similar to seed
      // This requires calling the related papers API
      // For now, we'll fetch related papers and filter by date
      try {
        // Note: We can't easily call our own API from here, so we'll implement inline
        // In production, consider using a service layer
        const { getVectorSearchService } = await import('@/lib/vectorSearch');
        const vectorSearch = getVectorSearchService();

        const relatedIds = await vectorSearch.findRelatedPapers(
          config.seed_paper_id,
          50
        );

        if (relatedIds.length > 0) {
          // Fetch paper details
          const { data: relatedPapers } = await supabase
            .from('papers')
            .select('id, title, published')
            .in('id', relatedIds);

          if (relatedPapers) {
            // Filter by date
            newPapers = relatedPapers
              .filter((p: any) => p.published && new Date(p.published) >= sinceDate)
              .map((p: any) => ({
                id: p.id,
                title: p.title,
                published_at: p.published
              }));
          }
        }
      } catch (error) {
        console.error(`[Alert Cron] Error fetching related papers for alert ${alertId}:`, error);
      }
      break;

    default:
      console.warn(`[Alert Cron] Unknown alert type: ${alert_type}`);
      return;
  }

  if (newPapers.length === 0) {
    console.log(`[Alert Cron] No new papers found for alert ${alertId}`);

    // Update last_checked_at even if no papers found
    await supabase
      .from('scholar_alerts')
      .update({ last_checked_at: new Date().toISOString() })
      .eq('id', alertId);

    return;
  }

  console.log(`[Alert Cron] Found ${newPapers.length} new papers for alert ${alertId}`);
  stats.papersDiscovered += newPapers.length;

  // Check which papers user has already seen
  const { data: existingInteractions } = await supabase
    .from('user_paper_interactions')
    .select('paper_id')
    .eq('user_id', user_id)
    .in('paper_id', newPapers.map(p => p.id));

  const seenPaperIds = new Set(
    existingInteractions?.map((i: any) => i.paper_id) || []
  );

  // Also check alert_feed_queue to avoid duplicates
  const { data: existingQueue } = await supabase
    .from('alert_feed_queue')
    .select('paper_id')
    .eq('user_id', user_id)
    .in('paper_id', newPapers.map(p => p.id));

  const queuedPaperIds = new Set(
    existingQueue?.map((q: any) => q.paper_id) || []
  );

  // Filter out papers user has already seen or that are queued
  const unseenPapers = newPapers.filter(
    p => !seenPaperIds.has(p.id) && !queuedPaperIds.has(p.id)
  );

  if (unseenPapers.length === 0) {
    console.log(`[Alert Cron] All papers already seen by user ${user_id}`);

    // Update last_checked_at and last_triggered_at
    await supabase
      .from('scholar_alerts')
      .update({
        last_checked_at: new Date().toISOString(),
        papers_found_count: alert.papers_found_count + newPapers.length
      })
      .eq('id', alertId);

    return;
  }

  console.log(`[Alert Cron] Queueing ${unseenPapers.length} new papers for user ${user_id}`);

  // Add papers to alert_papers table
  const alertPapersData = unseenPapers.map((paper, index) => ({
    alert_id: alertId,
    paper_id: paper.id,
    discovered_at: new Date().toISOString(),
    relevance_score: 1.0 - (index / unseenPapers.length) * 0.3, // Decreasing relevance
  }));

  const { error: insertAlertPapersError } = await supabase
    .from('alert_papers')
    .insert(alertPapersData);

  if (insertAlertPapersError) {
    console.error(`[Alert Cron] Error inserting alert_papers:`, insertAlertPapersError);
  }

  // Add papers to alert_feed_queue
  const queueData = unseenPapers.map((paper, index) => ({
    user_id,
    paper_id: paper.id,
    alert_id: alertId,
    relevance_score: 1.0 - (index / unseenPapers.length) * 0.3,
    queued_at: new Date().toISOString(),
  }));

  const { error: insertQueueError } = await supabase
    .from('alert_feed_queue')
    .upsert(queueData, {
      onConflict: 'user_id,paper_id',
      // If conflict, keep higher relevance score
    });

  if (insertQueueError) {
    console.error(`[Alert Cron] Error inserting to queue:`, insertQueueError);
  } else {
    stats.papersQueued += unseenPapers.length;
  }

  // Update alert metadata
  await supabase
    .from('scholar_alerts')
    .update({
      last_checked_at: new Date().toISOString(),
      last_triggered_at: new Date().toISOString(),
      papers_found_count: alert.papers_found_count + unseenPapers.length
    })
    .eq('id', alertId);
}

/**
 * GET endpoint for manual trigger (for testing)
 */
export async function GET(request: NextRequest) {
  // Redirect GET to POST for manual testing
  return POST(request);
}
