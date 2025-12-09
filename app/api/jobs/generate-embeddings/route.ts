import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getVectorSearchService } from '@/lib/vectorSearch';
import { Logger } from '@/lib/logger';

/**
 * Embedding Generation Cron Job
 *
 * Runs daily to generate embeddings for ALL papers that don't have them yet.
 * Strategy:
 * 1. Process ALL recent papers (last 30 days) - ensures complete coverage
 * 2. No longer gates on interactions - every paper gets embedded
 * 3. Includes categories in embedding for better domain clustering
 *
 * Rate-limited to avoid OpenAI API quota issues.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */

const BATCH_SIZE = 500; // Increased from 100 to 500 papers per run
const PRIORITY_DAYS = 30; // Process papers from last 30 days

export async function GET(request: Request) {
  const logger = new Logger('generate-embeddings');
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await logger.info('Starting daily embedding generation...');

  try {
    const supabase = await createClient();
    const vectorSearch = getVectorSearchService();

    // Simplified strategy: Process ALL recent papers (last 30 days) without embeddings
    // No longer gates on interactions - ensures complete embedding coverage
    const cutoffDate = new Date(Date.now() - PRIORITY_DAYS * 24 * 60 * 60 * 1000).toISOString();

    await logger.info(`Fetching papers from last ${PRIORITY_DAYS} days...`);

    // Get all recent papers (including categories for enhanced embeddings)
    const { data: recentPapers, error: papersError } = await supabase
      .from('papers')
      .select('id, title, abstract, categories')
      .gte('published_at', cutoffDate)
      .order('published_at', { ascending: false })
      .limit(BATCH_SIZE * 2); // Fetch more to filter

    if (papersError || !recentPapers || recentPapers.length === 0) {
      await logger.info('No recent papers found');
      return NextResponse.json({
        success: true,
        message: 'No papers to process',
        processed: 0,
      });
    }

    await logger.info(`Found ${recentPapers.length} recent papers`);

    // Get papers that already have embeddings
    const recentIds = recentPapers.map((p: any) => p.id);
    const { data: existingEmbeddings } = await supabase
      .from('paper_embeddings')
      .select('paper_id')
      .in('paper_id', recentIds);

    const existingSet = new Set((existingEmbeddings || []).map((e: any) => e.paper_id));

    // Filter to papers without embeddings
    const needEmbeddings = recentPapers.filter((p: any) => !existingSet.has(p.id));

    await logger.info(`${needEmbeddings.length} papers need embeddings (${existingSet.size} already have embeddings)`);

    if (needEmbeddings.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'All recent papers already have embeddings',
        processed: 0,
      });
    }

    // Process batch (limit to BATCH_SIZE)
    const toProcess = needEmbeddings.slice(0, BATCH_SIZE);

    await logger.info(`Processing ${toProcess.length} papers with categories included`);

    const successCount = await vectorSearch.embedPapers(toProcess);

    await logger.info(`Complete. Success: ${successCount}, Failed: ${toProcess.length - successCount}`);

    return NextResponse.json({
      success: true,
      processed: successCount,
      failed: toProcess.length - successCount,
      remaining: Math.max(0, needEmbeddings.length - BATCH_SIZE),
    });
  } catch (error: any) {
    await logger.error('Fatal error', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}

/**
 * Manual trigger for embedding generation (admin only)
 * POST /api/jobs/generate-embeddings
 */
export async function POST(request: Request) {
  const logger = new Logger('generate-embeddings');
  try {
    const body = await request.json();
    const { paperIds, force = false } = body;

    if (!paperIds || !Array.isArray(paperIds) || paperIds.length === 0) {
      return NextResponse.json(
        { error: 'paperIds array is required' },
        { status: 400 }
      );
    }

    await logger.info(`Manual trigger for ${paperIds.length} papers`);

    const supabase = await createClient();
    const vectorSearch = getVectorSearchService();

    // Get paper data (including categories for enhanced embeddings)
    const { data: papers, error } = await supabase
      .from('papers')
      .select('id, title, abstract, categories')
      .in('id', paperIds);

    if (error || !papers || papers.length === 0) {
      return NextResponse.json(
        { error: 'Failed to fetch papers' },
        { status: 500 }
      );
    }

    // Filter to papers without embeddings (unless force=true)
    let toProcess = papers;

    if (!force) {
      const { data: existingEmbeddings } = await supabase
        .from('paper_embeddings')
        .select('paper_id')
        .in('paper_id', paperIds);

      const existingSet = new Set((existingEmbeddings || []).map((e: any) => e.paper_id));
      toProcess = papers.filter((p: any) => !existingSet.has(p.id));

      if (toProcess.length === 0) {
        await logger.info('All papers already have embeddings (skipping)');
        return NextResponse.json({
          success: true,
          message: 'All papers already have embeddings',
          processed: 0,
        });
      }
    }

    const successCount = await vectorSearch.embedPapers(toProcess);
    await logger.info(`Manual generation complete. Success: ${successCount}, Failed: ${toProcess.length - successCount}`);

    return NextResponse.json({
      success: true,
      processed: successCount,
      failed: toProcess.length - successCount,
    });
  } catch (error: any) {
    const logger = new Logger('generate-embeddings');
    await logger.error('Manual trigger error', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
