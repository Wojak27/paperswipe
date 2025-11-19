/**
 * Alert Papers Service
 *
 * Functions for fetching and managing papers from user alerts
 * These papers are injected into the user's daily slate with priority
 */

import { createClient } from '@/lib/supabase/server';

export interface AlertPaper {
  paper_id: string;
  alert_id: string;
  alert_name: string;
  alert_type: string;
  relevance_score: number;
  queued_at: string;
}

/**
 * Get papers from user's alerts that are waiting in the feed queue
 * These should be prioritized and shown first in the slate
 */
export async function getAlertPapersForUser(
  userId: string,
  limit: number = 20
): Promise<AlertPaper[]> {
  const supabase = await createClient();

  // Fetch papers from alert_feed_queue with alert metadata
  const { data, error } = await supabase
    .from('alert_feed_queue')
    .select(`
      paper_id,
      alert_id,
      relevance_score,
      queued_at,
      scholar_alerts!inner (
        name,
        alert_type
      )
    `)
    .eq('user_id', userId)
    .order('relevance_score', { ascending: false })
    .order('queued_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[Alert Papers] Error fetching alert papers:', error);
    return [];
  }

  if (!data || data.length === 0) {
    return [];
  }

  // Format the results
  const alertPapers: AlertPaper[] = data.map((item: any) => ({
    paper_id: item.paper_id,
    alert_id: item.alert_id,
    alert_name: item.scholar_alerts?.name || 'Unknown Alert',
    alert_type: item.scholar_alerts?.alert_type || 'unknown',
    relevance_score: item.relevance_score || 0.5,
    queued_at: item.queued_at,
  }));

  console.log(`[Alert Papers] Found ${alertPapers.length} alert papers for user ${userId}`);

  return alertPapers;
}

/**
 * Mark alert papers as presented to the user
 * This prevents showing them again in future slates
 */
export async function markAlertPapersAsPresented(
  userId: string,
  paperIds: string[]
): Promise<void> {
  if (paperIds.length === 0) return;

  const supabase = await createClient();

  // First get all alert IDs for this user
  const { data: alertData } = await supabase
    .from('scholar_alerts')
    .select('id')
    .eq('user_id', userId);

  const alertIds = alertData?.map(a => a.id) || [];

  // Update alert_papers table to mark as presented
  const { error: updateError } = alertIds.length > 0 ? await supabase
    .from('alert_papers')
    .update({
      presented_to_user: true,
      presented_at: new Date().toISOString(),
    })
    .in('paper_id', paperIds)
    .eq('presented_to_user', false)
    .in('alert_id', alertIds) : { error: null };

  if (updateError) {
    console.error('[Alert Papers] Error marking papers as presented:', updateError);
  }

  // Remove from feed queue
  const { error: deleteError } = await supabase
    .from('alert_feed_queue')
    .delete()
    .eq('user_id', userId)
    .in('paper_id', paperIds);

  if (deleteError) {
    console.error('[Alert Papers] Error removing from queue:', deleteError);
  }

  console.log(`[Alert Papers] Marked ${paperIds.length} papers as presented for user ${userId}`);
}

/**
 * Get alert metadata for papers (used to display badges in UI)
 * Returns a map of paper_id -> alert info
 */
export async function getAlertMetadataForPapers(
  userId: string,
  paperIds: string[]
): Promise<Map<string, { alertName: string; alertType: string }>> {
  if (paperIds.length === 0) return new Map();

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('alert_feed_queue')
    .select(`
      paper_id,
      scholar_alerts!inner (
        name,
        alert_type
      )
    `)
    .eq('user_id', userId)
    .in('paper_id', paperIds);

  if (error || !data) {
    console.error('[Alert Papers] Error fetching alert metadata:', error);
    return new Map();
  }

  const metadataMap = new Map<string, { alertName: string; alertType: string }>();

  data.forEach((item: any) => {
    if (item.scholar_alerts) {
      metadataMap.set(item.paper_id, {
        alertName: item.scholar_alerts.name,
        alertType: item.scholar_alerts.alert_type,
      });
    }
  });

  return metadataMap;
}

/**
 * Get count of pending alert papers for a user
 * Useful for showing a badge/notification
 */
export async function getAlertPapersCount(userId: string): Promise<number> {
  const supabase = await createClient();

  const { count, error } = await supabase
    .from('alert_feed_queue')
    .select('paper_id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) {
    console.error('[Alert Papers] Error counting alert papers:', error);
    return 0;
  }

  return count || 0;
}
