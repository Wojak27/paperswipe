/**
 * Alert Metadata API
 *
 * GET /api/alerts/metadata?paper_ids=id1,id2,id3
 * Returns alert information for given papers (for displaying badges in UI)
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get paper IDs from query params
    const searchParams = request.nextUrl.searchParams;
    const paperIdsParam = searchParams.get('paper_ids');

    if (!paperIdsParam) {
      return NextResponse.json({ error: 'paper_ids parameter is required' }, { status: 400 });
    }

    const paperIds = paperIdsParam.split(',').filter(id => id.trim());

    if (paperIds.length === 0) {
      return NextResponse.json({ metadata: {} });
    }

    // Fetch alert metadata for these papers
    const { data, error } = await supabase
      .from('alert_feed_queue')
      .select(`
        paper_id,
        alert_id,
        relevance_score,
        scholar_alerts!inner (
          name,
          alert_type
        )
      `)
      .eq('user_id', user.id)
      .in('paper_id', paperIds);

    if (error) {
      console.error('[Alert Metadata] Error fetching metadata:', error);
      return NextResponse.json({ error: 'Failed to fetch metadata' }, { status: 500 });
    }

    // Format as map: paper_id -> alert info
    const metadata: Record<string, any> = {};

    (data || []).forEach((item: any) => {
      metadata[item.paper_id] = {
        alertId: item.alert_id,
        alertName: item.scholar_alerts?.name || 'Unknown Alert',
        alertType: item.scholar_alerts?.alert_type || 'unknown',
        relevanceScore: item.relevance_score,
      };
    });

    return NextResponse.json({ metadata });

  } catch (error) {
    console.error('[Alert Metadata] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
