import { NextRequest, NextResponse } from 'next/server';
import { fetchRecentByCategories, ARXIV_CATEGORIES } from '@/lib/arxiv';
import { createServiceClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret (optional but recommended)
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = await createServiceClient();

    // Fetch recent papers for tracked categories
    // Increased from 200→1000 papers and 2→7 days to ensure comprehensive coverage
    // With 6-hour cron frequency, this provides multiple opportunities to capture new papers
    const categories = ARXIV_CATEGORIES.map(c => c.id);
    const papers = await fetchRecentByCategories(categories, 1000, 7); // Last 7 days

    console.log(`[Ingest] Fetched ${papers.length} papers from arXiv (last 7 days)`);

    if (papers.length === 0) {
      return NextResponse.json({ message: 'No papers to ingest' });
    }

    // Upsert to DB
    const { error } = await supabase
      .from('papers')
      .upsert(
        papers.map(p => ({
          id: p.id,
          version: p.version,
          title: p.title,
          abstract: p.abstract,
          authors: p.authors,
          categories: p.categories,
          published_at: p.published_at,
          pdf_url: p.pdf_url,
          abs_url: p.abs_url,
          code_url: p.code_url,
        })),
        { onConflict: 'id' }
      );

    if (error) {
      console.error('[Ingest] Error upserting papers:', error);
      return NextResponse.json(
        { error: 'Failed to upsert papers' },
        { status: 500 }
      );
    }

    console.log(`[Ingest] Successfully ingested ${papers.length} papers into database`);

    // Trigger embedding generation for new papers (fire-and-forget)
    // Don't await - let embeddings be generated asynchronously
    if (papers.length > 0 && process.env.NEXT_PUBLIC_APP_URL) {
      const paperIds = papers.map(p => p.id);
      fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/generate-embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.CRON_SECRET || ''}`,
        },
        body: JSON.stringify({ paperIds: paperIds.slice(0, 500) }), // Limit to 500 for this batch
      }).catch(err => console.error('[Ingest] Failed to trigger embedding generation:', err));
    }

    return NextResponse.json({
      message: `Ingested ${papers.length} papers`,
      count: papers.length,
    });
  } catch (error) {
    console.error('Error in /api/jobs/ingest:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
