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
    const categories = ARXIV_CATEGORIES.map(c => c.id);
    const papers = await fetchRecentByCategories(categories, 200, 2); // Last 2 days

    console.log(`Fetched ${papers.length} papers from arXiv`);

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
      console.error('Error upserting papers:', error);
      return NextResponse.json(
        { error: 'Failed to upsert papers' },
        { status: 500 }
      );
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
