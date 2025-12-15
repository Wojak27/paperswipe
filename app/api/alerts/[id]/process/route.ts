/**
 * Process Alert Immediately
 *
 * POST /api/alerts/[id]/process
 * Immediately processes a single alert to populate it with papers
 * Called after creating a new alert for instant feedback
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  searchByKeyword,
  searchByAuthor,
  fetchRecentByCategories,
} from '@/lib/papers';
import { getVectorSearchService } from '@/lib/vectorSearch';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const alertId = params.id;

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Fetch the alert
    const { data: alert, error: fetchError } = await supabase
      .from('scholar_alerts')
      .select('*')
      .eq('id', alertId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !alert) {
      return NextResponse.json(
        { error: 'Alert not found' },
        { status: 404 }
      );
    }

    console.log(`[Alert Process] Processing alert ${alertId} for user ${user.id}`);

    let newPapers: any[] = [];

    // Execute search based on alert type
    switch (alert.alert_type) {
      case 'keyword':
        newPapers = await searchByKeyword(
          alert.config.query,
          alert.config.categories,
          20 // Initial batch
        );
        break;

      case 'author':
        newPapers = await searchByAuthor(
          alert.config.author_name,
          20
        );
        break;

      case 'category':
        newPapers = await fetchRecentByCategories(
          alert.config.categories,
          20
        );
        break;

      case 'related_papers':
        try {
          const vectorSearch = getVectorSearchService();
          const relatedIds = await vectorSearch.findRelatedPapers(
            alert.config.seed_paper_id,
            20
          );

          if (relatedIds.length > 0) {
            const { data: relatedPapers } = await supabase
              .from('papers')
              .select('id, title, published')
              .in('id', relatedIds);

            if (relatedPapers) {
              newPapers = relatedPapers.map((p: any) => ({
                id: p.id,
                title: p.title,
                published_at: p.published
              }));
            }
          }
        } catch (error) {
          console.error(`[Alert Process] Error fetching related papers:`, error);
        }
        break;

      default:
        return NextResponse.json(
          { error: 'Unknown alert type' },
          { status: 400 }
        );
    }

    if (newPapers.length === 0) {
      // Update last_checked_at even if no papers found
      await supabase
        .from('scholar_alerts')
        .update({
          last_checked_at: new Date().toISOString(),
          last_triggered_at: new Date().toISOString()
        })
        .eq('id', alertId);

      return NextResponse.json({
        message: 'No papers found matching this alert',
        papersFound: 0
      });
    }

    console.log(`[Alert Process] Found ${newPapers.length} papers`);

    // First, ensure all papers exist in the papers table
    const papersToInsert = newPapers.map(p => ({
      id: p.id,
      title: p.title,
      abstract: p.abstract || null,
      authors: p.authors || [],
      published_at: p.published_at || p.published || new Date().toISOString(),
      updated_at: p.updated_at || p.updated || new Date().toISOString(),
      pdf_url: p.pdf_url || `https://arxiv.org/pdf/${p.id}.pdf`,
      categories: p.categories || [],
    }));

    const { error: upsertError } = await supabase
      .from('papers')
      .upsert(papersToInsert, {
        onConflict: 'id',
        ignoreDuplicates: false,
      });

    if (upsertError) {
      console.error('[Alert Process] Error upserting papers:', upsertError);
    }

    // Insert ALL found papers into alert_papers table (for "View papers" display)
    // Use upsert to avoid duplicates when alert is re-run
    const alertPapersData = newPapers.map((paper, index) => ({
      alert_id: alertId,
      paper_id: paper.id,
      discovered_at: new Date().toISOString(),
      relevance_score: 1.0 - (index / newPapers.length) * 0.3,
    }));

    const { error: alertPapersError } = await supabase
      .from('alert_papers')
      .upsert(alertPapersData, {
        onConflict: 'alert_id,paper_id',
        ignoreDuplicates: true,
      });

    if (alertPapersError) {
      console.error('[Alert Process] Error inserting alert_papers:', alertPapersError);
    }

    // Check which papers user has already seen (for feed queue filtering)
    const { data: existingInteractions } = await supabase
      .from('user_paper_interactions')
      .select('paper_id')
      .eq('user_id', user.id)
      .in('paper_id', newPapers.map(p => p.id));

    const seenPaperIds = new Set(
      existingInteractions?.map((i: any) => i.paper_id) || []
    );

    // Check alert_feed_queue to avoid duplicates
    const { data: existingQueue } = await supabase
      .from('alert_feed_queue')
      .select('paper_id')
      .eq('user_id', user.id)
      .in('paper_id', newPapers.map(p => p.id));

    const queuedPaperIds = new Set(
      existingQueue?.map((q: any) => q.paper_id) || []
    );

    // Filter out already seen/queued papers (only for feed queue)
    const unseenPapers = newPapers.filter(
      p => !seenPaperIds.has(p.id) && !queuedPaperIds.has(p.id)
    );

    if (unseenPapers.length === 0) {
      await supabase
        .from('scholar_alerts')
        .update({
          last_checked_at: new Date().toISOString(),
          last_triggered_at: new Date().toISOString(),
          papers_found_count: alert.papers_found_count + newPapers.length
        })
        .eq('id', alertId);

      return NextResponse.json({
        message: 'All papers already seen',
        totalPapersFound: newPapers.length,
        newPapersQueued: 0,
        papersFound: newPapers.length,
        papersQueued: 0
      });
    }

    // Add papers to alert_feed_queue
    const queueData = unseenPapers.map((paper, index) => ({
      user_id: user.id,
      paper_id: paper.id,
      alert_id: alertId,
      relevance_score: 1.0 - (index / unseenPapers.length) * 0.3,
      queued_at: new Date().toISOString(),
    }));

    await supabase
      .from('alert_feed_queue')
      .upsert(queueData, {
        onConflict: 'user_id,paper_id',
      });

    // Update alert metadata
    await supabase
      .from('scholar_alerts')
      .update({
        last_checked_at: new Date().toISOString(),
        last_triggered_at: new Date().toISOString(),
        papers_found_count: alert.papers_found_count + unseenPapers.length
      })
      .eq('id', alertId);

    console.log(`[Alert Process] Found ${newPapers.length} total papers, queued ${unseenPapers.length} new papers for user ${user.id}`);

    return NextResponse.json({
      message: 'Alert processed successfully',
      totalPapersFound: newPapers.length,
      newPapersQueued: unseenPapers.length,
      papersFound: newPapers.length,
      papersQueued: unseenPapers.length,
      alert: {
        id: alertId,
        name: alert.name,
        papers_found_count: alert.papers_found_count + unseenPapers.length
      }
    });

  } catch (error) {
    console.error('[Alert Process] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to process alert',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
