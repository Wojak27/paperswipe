import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { enrichArxivPapersWithCitations } from '@/lib/semantic-scholar';

/**
 * Citation Enrichment Cron Job
 *
 * Enriches papers with citation data from Semantic Scholar using batch API.
 * Processes papers in batches of 500 (1 API call per 500 papers).
 *
 * Strategy:
 * 1. Find papers without citation_count (not yet enriched)
 * 2. Batch fetch citation data from Semantic Scholar (500 at a time)
 * 3. Update database with citation counts and Semantic Scholar IDs
 *
 * Runs daily at 3:00 AM UTC (via Vercel Cron)
 * Protected by CRON_SECRET header
 */

const BATCH_SIZE = 5000; // Papers to process per cron run (= 10 API calls)

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[Citation Enrichment] Starting...');

    const supabase = await createServiceClient();

    // Get papers without citation data (prioritize recent papers)
    const { data: papers, error: fetchError } = await supabase
      .from('papers')
      .select('id')
      .is('citation_count', null)
      .order('published_at', { ascending: false })
      .limit(BATCH_SIZE);

    if (fetchError) {
      console.error('[Citation Enrichment] Error fetching papers:', fetchError);
      return NextResponse.json(
        { error: 'Failed to fetch papers' },
        { status: 500 }
      );
    }

    if (!papers || papers.length === 0) {
      console.log('[Citation Enrichment] No papers to enrich');
      return NextResponse.json({
        success: true,
        message: 'All papers already have citation data',
        processed: 0,
      });
    }

    console.log(`[Citation Enrichment] Found ${papers.length} papers without citation data`);

    const paperIds = papers.map(p => p.id);

    // Enrich with Semantic Scholar batch API
    // This is VERY efficient: 500 papers = 1 API call
    // So 5000 papers = 10 API calls = 10 seconds total
    console.log('[Citation Enrichment] Fetching citation data from Semantic Scholar...');
    const enrichmentMap = await enrichArxivPapersWithCitations(paperIds);

    console.log(`[Citation Enrichment] Retrieved citation data for ${enrichmentMap.size} papers`);

    if (enrichmentMap.size === 0) {
      return NextResponse.json({
        success: true,
        message: 'No citation data found',
        processed: 0,
        attempted: paperIds.length,
      });
    }

    // Update database with citation data
    let successCount = 0;
    let errorCount = 0;

    // Process in batches for database updates
    const dbBatchSize = 100;
    const updates: Array<{
      id: string;
      citation_count: number;
      reference_count: number;
      semantic_scholar_id: string;
    }> = [];

    for (const [arxivId, data] of enrichmentMap.entries()) {
      updates.push({
        id: arxivId,
        citation_count: data.citationCount,
        reference_count: data.referenceCount,
        semantic_scholar_id: data.semanticScholarId,
      });
    }

    // Batch update database
    for (let i = 0; i < updates.length; i += dbBatchSize) {
      const batch = updates.slice(i, i + dbBatchSize);

      try {
        const { error: updateError } = await supabase
          .from('papers')
          .upsert(
            batch.map(update => ({
              id: update.id,
              citation_count: update.citation_count,
              reference_count: update.reference_count,
              semantic_scholar_id: update.semantic_scholar_id,
            })),
            { onConflict: 'id' }
          );

        if (updateError) {
          console.error(`[Citation Enrichment] Error updating batch starting at ${i}:`, updateError);
          errorCount += batch.length;
        } else {
          successCount += batch.length;
        }
      } catch (error) {
        console.error(`[Citation Enrichment] Failed to update batch ${i}:`, error);
        errorCount += batch.length;
      }
    }

    console.log(`[Citation Enrichment] Complete. Success: ${successCount}, Errors: ${errorCount}`);

    return NextResponse.json({
      success: true,
      processed: successCount,
      failed: errorCount,
      notFound: paperIds.length - enrichmentMap.size,
      remaining: Math.max(0, paperIds.length - enrichmentMap.size),
    });
  } catch (error) {
    console.error('[Citation Enrichment] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
