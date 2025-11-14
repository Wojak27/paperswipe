import { NextRequest, NextResponse } from 'next/server';
import { fetchPaperById } from '@/lib/arxiv';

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
        const paper = await fetchPaperById(arxivId);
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

    // Try searching arXiv by title or author
    console.log(`[Resolve API] Attempting title/author search: "${query}"`);

    // Use arXiv search API
    const searchQuery = `search_query=${encodeURIComponent(query)}&max_results=1`;
    const url = `https://export.arxiv.org/api/query?${searchQuery}`;

    const response = await fetch(url, {
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      throw new Error(`arXiv API error: ${response.status}`);
    }

    const xmlText = await response.text();

    // Parse XML to check if we got results
    if (!xmlText.includes('<entry>')) {
      console.log(`[Resolve API] No results found for query: "${query}"`);
      return NextResponse.json(
        { error: 'Paper not found on arXiv' },
        { status: 404 }
      );
    }

    // Extract paper data from XML
    const { parseArxivXML } = await import('@/lib/arxiv');
    const papers = parseArxivXML(xmlText);

    if (papers.length === 0) {
      return NextResponse.json(
        { error: 'Paper not found on arXiv' },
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
    console.error('[Resolve API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to resolve citation' },
      { status: 500 }
    );
  }
}
