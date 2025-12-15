import { NextRequest, NextResponse } from 'next/server';
import { extractArxivIds } from '@/lib/ids';
import { fetchByIds } from '@/lib/papers';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const idsParam = searchParams.get('ids');

    if (!idsParam) {
      return NextResponse.json({ items: [] });
    }

    const ids = extractArxivIds(idsParam);
    const limitedIds = ids.slice(0, 5); // Max 5

    if (limitedIds.length === 0) {
      return NextResponse.json({ items: [] });
    }

    const supabase = await createClient();

    // Try DB first
    const { data: dbPapers } = await supabase
      .from('papers')
      .select('id, title, authors, categories, published_at, abs_url, pdf_url')
      .in('id', limitedIds);

    const dbPapersMap = new Map((dbPapers || []).map(p => [p.id, p]));

    // Find missing IDs
    const missingIds = limitedIds.filter(id => !dbPapersMap.has(id));

    // Fetch missing from arXiv
    let arxivPapers: any[] = [];
    if (missingIds.length > 0) {
      arxivPapers = await fetchByIds(missingIds);

      // Upsert to DB (fire and forget)
      if (arxivPapers.length > 0) {
        void supabase
          .from('papers')
          .upsert(
            arxivPapers.map(p => ({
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
            }))
          );
      }
    }

    // Combine results
    const allPapers = [
      ...(dbPapers || []).map(p => ({
        id: p.id,
        title: p.title,
        authors_short: p.authors.slice(0, 3).join(', ') + (p.authors.length > 3 ? ` +${p.authors.length - 3}` : ''),
        categories: p.categories,
        published_at: p.published_at,
        abs_url: p.abs_url,
        pdf_url: p.pdf_url,
      })),
      ...arxivPapers.map(p => ({
        id: p.id,
        title: p.title,
        authors_short: p.authors.slice(0, 3).join(', ') + (p.authors.length > 3 ? ` +${p.authors.length - 3}` : ''),
        categories: p.categories,
        published_at: p.published_at,
        abs_url: p.abs_url,
        pdf_url: p.pdf_url,
      })),
    ];

    return NextResponse.json(
      { items: allPapers },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800',
        },
      }
    );
  } catch (error) {
    console.error('Error in /api/seeds/resolve:', error);
    return NextResponse.json(
      { error: 'Failed to resolve seeds' },
      { status: 500 }
    );
  }
}
