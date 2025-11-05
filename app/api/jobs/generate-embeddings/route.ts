import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getVectorSearchService } from '@/lib/vectorSearch';

/**
 * Embedding Generation Cron Job
 *
 * Runs daily to generate embeddings for papers that don't have them yet.
 * Prioritizes papers that:
 * 1. Have been hot/bookmarked by users
 * 2. Are recent (last 30 days)
 * 3. Don't have embeddings yet
 *
 * Rate-limited to avoid OpenAI API quota issues.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */

const BATCH_SIZE = 100; // Papers to process per run
const PRIORITY_DAYS = 30; // Prioritize papers from last 30 days

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Embedding Generation] Starting...');

  try {
    const supabase = await createClient();
    const vectorSearch = getVectorSearchService();

    // Get papers without embeddings, prioritized by:
    // 1. Papers with interactions (hot/bookmark)
    // 2. Recent papers
    const cutoffDate = new Date(Date.now() - PRIORITY_DAYS * 24 * 60 * 60 * 1000).toISOString();

    // First, get papers that have been interacted with
    const { data: interactedPapers, error: interactedError } = await supabase
      .from('interactions')
      .select('paper_id')
      .in('action', ['hot', 'bookmark'])
      .order('created_at', { ascending: false });

    if (interactedError) {
      console.error('[Embedding Generation] Error fetching interactions:', interactedError);
      return NextResponse.json({ error: 'Failed to fetch interactions' }, { status: 500 });
    }

    // Get unique paper IDs that have been interacted with
    const interactedPaperIds = [...new Set((interactedPapers || []).map((i: any) => i.paper_id))];

    // Get papers that don't have embeddings yet
    const { data: existingEmbeddings } = await supabase
      .from('paper_embeddings')
      .select('paper_id')
      .in('paper_id', interactedPaperIds);

    const existingSet = new Set((existingEmbeddings || []).map((e: any) => e.paper_id));

    // Papers that need embeddings
    const needEmbeddings = interactedPaperIds.filter(id => !existingSet.has(id));

    console.log(`[Embedding Generation] Found ${needEmbeddings.length} interacted papers without embeddings`);

    // Get full paper data for these papers
    const { data: papers, error: papersError } = await supabase
      .from('papers')
      .select('id, title, abstract')
      .in('id', needEmbeddings.slice(0, BATCH_SIZE));

    if (papersError) {
      console.error('[Embedding Generation] Error fetching papers:', papersError);
      return NextResponse.json({ error: 'Failed to fetch papers' }, { status: 500 });
    }

    if (!papers || papers.length === 0) {
      console.log('[Embedding Generation] No papers to process from interactions, checking recent papers');

      // If no interacted papers need embeddings, process recent papers
      const { data: recentPapers } = await supabase
        .from('papers')
        .select('id, title, abstract')
        .gte('published_at', cutoffDate)
        .order('published_at', { ascending: false })
        .limit(BATCH_SIZE * 2); // Get more to filter

      if (!recentPapers || recentPapers.length === 0) {
        console.log('[Embedding Generation] No recent papers to process');
        return NextResponse.json({
          success: true,
          message: 'No papers to process',
          processed: 0,
        });
      }

      // Filter to papers without embeddings
      const recentIds = recentPapers.map((p: any) => p.id);
      const { data: recentEmbeddings } = await supabase
        .from('paper_embeddings')
        .select('paper_id')
        .in('paper_id', recentIds);

      const recentExistingSet = new Set((recentEmbeddings || []).map((e: any) => e.paper_id));
      const recentNeedEmbeddings = recentPapers.filter((p: any) => !recentExistingSet.has(p.id));

      if (recentNeedEmbeddings.length === 0) {
        console.log('[Embedding Generation] All recent papers already have embeddings');
        return NextResponse.json({
          success: true,
          message: 'All recent papers have embeddings',
          processed: 0,
        });
      }

      // Process recent papers
      const toProcess = recentNeedEmbeddings.slice(0, BATCH_SIZE);
      console.log(`[Embedding Generation] Processing ${toProcess.length} recent papers`);

      const successCount = await vectorSearch.embedPapers(toProcess);

      console.log(`[Embedding Generation] Complete. Processed: ${successCount}/${toProcess.length}`);

      return NextResponse.json({
        success: true,
        processed: successCount,
        failed: toProcess.length - successCount,
        type: 'recent',
      });
    }

    // Process interacted papers
    console.log(`[Embedding Generation] Processing ${papers.length} interacted papers`);

    const successCount = await vectorSearch.embedPapers(papers);

    console.log(`[Embedding Generation] Complete. Processed: ${successCount}/${papers.length}`);

    return NextResponse.json({
      success: true,
      processed: successCount,
      failed: papers.length - successCount,
      type: 'interacted',
    });
  } catch (error) {
    console.error('[Embedding Generation] Fatal error:', error);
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
  try {
    const body = await request.json();
    const { paperIds, force = false } = body;

    if (!paperIds || !Array.isArray(paperIds) || paperIds.length === 0) {
      return NextResponse.json(
        { error: 'paperIds array is required' },
        { status: 400 }
      );
    }

    console.log(`[Embedding Generation] Manual trigger for ${paperIds.length} papers`);

    const supabase = await createClient();
    const vectorSearch = getVectorSearchService();

    // Get paper data
    const { data: papers, error } = await supabase
      .from('papers')
      .select('id, title, abstract')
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
        return NextResponse.json({
          success: true,
          message: 'All papers already have embeddings',
          processed: 0,
        });
      }
    }

    const successCount = await vectorSearch.embedPapers(toProcess);

    return NextResponse.json({
      success: true,
      processed: successCount,
      failed: toProcess.length - successCount,
    });
  } catch (error) {
    console.error('[Embedding Generation] Manual trigger error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
