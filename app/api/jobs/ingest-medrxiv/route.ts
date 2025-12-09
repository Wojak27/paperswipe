import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { FetchSessionLogger } from '@/lib/fetch-logger';
import { fetchBiorxivPapers } from '@/lib/biorxiv';
import { cronLogger } from '@/lib/cron-logger';

export const runtime = 'nodejs';

/**
 * Cron job to ingest papers from medRxiv
 * Runs daily to fetch new medical preprints and add them to the database
 */
export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    console.error('[medRxiv Ingest] Unauthorized request');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const logger = new FetchSessionLogger('medrxiv-ingest');
  const cronStartTime = cronLogger.start('ingest-medrxiv', {
    source: 'medRxiv',
    message: 'Starting medRxiv paper ingestion',
  });

  try {
    await logger.start({
      source: 'medRxiv',
      message: 'Starting medRxiv paper ingestion',
    });

    const supabase = await createServiceClient();

    // Fetch papers from medRxiv (last 2 days, up to 500 papers)
    console.log('[medRxiv Ingest] Fetching papers from medRxiv...');
    let papers = [];
    try {
      papers = await fetchBiorxivPapers('medrxiv', 500, 2);
    } catch (fetchError: any) {
      console.error('[medRxiv Ingest] API fetch error (will retry later):', fetchError.message);
      // Log the error but don't fail the job - APIs can be temporarily unavailable
      await logger.error(
        `API fetch failed: ${fetchError.message}. Will retry on next scheduled run.`,
        { error_type: 'api_fetch_error' }
      );
      return NextResponse.json({
        success: false,
        papers_processed: 0,
        papers_created: 0,
        papers_updated: 0,
        papers_skipped: 0,
        error: fetchError.message,
        note: 'Fetch error - will retry on next scheduled run',
      }, { status: 200 }); // Return 200 so cron doesn't retry immediately
    }

    let created = 0;
    let updated = 0;
    let skipped = 0;

    // Process each paper
    for (const paper of papers) {
      try {
        // Check if paper already exists
        const { data: existing } = await supabase
          .from('papers')
          .select('id')
          .eq('doi', paper.doi)
          .maybeSingle();

        if (existing) {
          // Update existing paper
          const { error: updateError } = await supabase
            .from('papers')
            .update({
              source: 'medrxiv',
              title: paper.title,
              authors: paper.authors,
              venue: paper.venue,
              external_ids: paper.external_ids,
            })
            .eq('id', existing.id);

          if (updateError) {
            console.error(`[medRxiv Ingest] Error updating paper ${paper.doi}:`, updateError);
            skipped++;
          } else {
            updated++;
          }
        } else {
          // Create new paper
          const { error: insertError } = await supabase
            .from('papers')
            .insert({
              id: paper.id,
              title: paper.title,
              abstract: paper.abstract,
              authors: paper.authors,
              categories: paper.categories,
              published_at: new Date(paper.published_date).toISOString(),
              pdf_url: paper.url,
              abs_url: paper.url,
              source: 'medrxiv',
              venue: paper.venue,
              external_ids: paper.external_ids,
            });

          if (insertError) {
            console.error(`[medRxiv Ingest] Error inserting paper ${paper.doi}:`, insertError);
            skipped++;
          } else {
            created++;
          }
        }
      } catch (error) {
        console.error(`[medRxiv Ingest] Error processing paper:`, error);
        skipped++;
      }
    }

    // Log success
    await logger.success(
      papers.length,
      created,
      updated,
      skipped,
      {
        source: 'medRxiv',
        batch_size: papers.length,
        created,
        updated,
        skipped,
      }
    );

    cronLogger.success('ingest-medrxiv', cronStartTime, {
      source: 'medRxiv',
      batch_size: papers.length,
      papers_processed: papers.length,
      papers_created: created,
      papers_updated: updated,
      papers_skipped: skipped,
    });

    return NextResponse.json({
      success: true,
      papers_processed: papers.length,
      papers_created: created,
      papers_updated: updated,
      papers_skipped: skipped,
    });
  } catch (error: any) {
    console.error('[medRxiv Ingest] Fatal error:', error);

    try {
      await logger.error(
        error.message || 'Unknown error during medRxiv ingestion',
        { stack: error.stack }
      );
    } catch (logError) {
      console.error('[medRxiv Ingest] Error logging failure:', logError);
    }

    cronLogger.error('ingest-medrxiv', cronStartTime, error, {
      source: 'medRxiv',
      errorMessage: error.message,
    });

    return NextResponse.json(
      { error: error.message || 'Failed to ingest medRxiv papers' },
      { status: 500 }
    );
  }
}
