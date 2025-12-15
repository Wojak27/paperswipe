import { NextRequest, NextResponse } from 'next/server';
import { fetchById, searchByKeyword } from '@/lib/papers';

export const runtime = 'edge';

/**
 * Resolve a citation (arXiv ID, DOI, title, or author+year) to paper metadata
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('query');

    if (!query) {
      return NextResponse.json(
        { error: 'Missing query parameter' },
        { status: 400 }
      );
    }

    console.log(`[Resolve API] Attempting to resolve citation: "${query}"`);

    // Check if it looks like an arXiv ID
    const arxivIdMatch = query.match(/(\d{4}\.\d{4,5})(v\d+)?/);
    if (arxivIdMatch) {
      const arxivId = arxivIdMatch[1];
      console.log(`[Resolve API] Detected arXiv ID: ${arxivId}`);

      try {
        const paper = await fetchById(arxivId);
        if (paper) {
          return NextResponse.json(paper, {
            headers: {
              'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
            },
          });
        }
      } catch (error) {
        console.error(`[Resolve API] Failed to fetch arXiv paper ${arxivId}:`, error);
      }
    }

    // Check if it looks like a DOI
    if (query.startsWith('10.')) {
      console.log(`[Resolve API] Detected DOI: ${query}`);
      // For now, we can't resolve DOIs directly to arXiv
      // In the future, could implement DOI → CrossRef → arXiv lookup
      return NextResponse.json(
        { error: 'DOI resolution not yet implemented. arXiv papers only.' },
        { status: 501 }
      );
    }

    // Try searching OpenAlex by title or author
    console.log(`[Resolve API] Attempting title/author search: "${query}"`);

    // Use OpenAlex search API (via lib/arxiv wrapper)
    try {
      const papers = await searchByKeyword(query, undefined, 1);

      if (papers.length === 0) {
        console.log(`[Resolve API] No results found for query: "${query}"`);
        return NextResponse.json(
          { error: 'Paper not found' },
          { status: 404 }
        );
      }

      console.log(`[Resolve API] Resolved to paper: ${papers[0].title}`);
      return NextResponse.json(papers[0], {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
        },
      });
    } catch (error) {
      console.error(`[Resolve API] Search error:`, error);
      return NextResponse.json(
        { error: 'Failed to search for papers' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('[Resolve API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to resolve citation' },
      { status: 500 }
    );
  }
}
