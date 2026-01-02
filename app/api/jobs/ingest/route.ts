import { NextRequest, NextResponse } from 'next/server';
import { fetchPapersByArxivCategoryKeywords, ARXIV_CATEGORIES } from '@/lib/papers';
import { createServiceClient } from '@/lib/supabase/server';
import { Logger } from '@/lib/logger';

export async function POST(request: NextRequest) {
  const logger = new Logger('ingest');

  try {
    // Verify cron secret (optional but recommended)
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = await createServiceClient();

    // Fetch recent papers for tracked categories
    const categories = ARXIV_CATEGORIES.map(c => c.id);
    await logger.info(`Starting ingest. Fetching recent papers for categories: ${categories.join(', ')}`);

    // Increased from 200→1000 papers and 2→7 days to ensure comprehensive coverage
    let papers = await fetchPapersByArxivCategoryKeywords(categories, 1000);

    // Filter by date manually (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    papers = papers.filter(p => new Date(p.published_at) >= sevenDaysAgo);

    await logger.info(`Fetched ${papers.length} papers from arXiv`);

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
      await logger.error('Error upserting papers', error);
      return NextResponse.json(
        { error: 'Failed to upsert papers' },
        { status: 500 }
      );
    }

    await logger.info(`Successfully ingested ${papers.length} papers into database`);

    // Trigger embedding generation for new papers (fire-and-forget)
    if (papers.length > 0 && process.env.NEXT_PUBLIC_APP_URL) {
      const paperIds = papers.map(p => p.id);

      // Embeddings
      fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/generate-embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.CRON_SECRET || ''}`,
        },
        body: JSON.stringify({ paperIds: paperIds.slice(0, 500) }),
      })
        .then(() => logger.info(`Triggered embeddings for ${Math.min(papers.length, 500)} papers`))
        .catch(err => logger.error('Failed to trigger embedding generation', err));

      // PDF Download
      fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/jobs/download-pdfs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.CRON_SECRET || ''}`,
        },
        body: JSON.stringify({ paperIds: paperIds.slice(0, 50) }),
      })
        .then(() => logger.info(`Triggered PDF download for ${Math.min(papers.length, 50)} papers`))
        .catch(err => logger.error('Failed to trigger PDF download', err));
    }

    return NextResponse.json({
      message: `Ingested ${papers.length} papers`,
      count: papers.length,
    });
  } catch (error: any) {
    const logger = new Logger('ingest'); // Re-init in catch if needed, though closure captures it
    await logger.error('Critical failure in ingest job', error);

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
