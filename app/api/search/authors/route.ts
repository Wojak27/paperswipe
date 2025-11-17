/**
 * Author Search API
 *
 * GET /api/search/authors?q=query
 * Searches for authors using Semantic Scholar API
 */

import { NextRequest, NextResponse } from 'next/server';

const SEMANTIC_SCHOLAR_BASE_URL = 'https://api.semanticscholar.org/graph/v1';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');

    if (!query || query.trim().length < 2) {
      return NextResponse.json({ authors: [] });
    }

    // Search for authors using Semantic Scholar
    const response = await fetch(
      `${SEMANTIC_SCHOLAR_BASE_URL}/author/search?query=${encodeURIComponent(query)}&limit=10`,
      {
        headers: {
          'Accept': 'application/json',
        },
      }
    );

    if (!response.ok) {
      console.error('Semantic Scholar author search failed:', response.status);
      return NextResponse.json({ authors: [] });
    }

    const data = await response.json();
    const authors = (data.data || []).map((author: any) => ({
      id: author.authorId,
      name: author.name,
      paperCount: author.paperCount,
      citationCount: author.citationCount,
      hIndex: author.hIndex,
    }));

    return NextResponse.json({ authors });

  } catch (error) {
    console.error('[Author Search] Error:', error);
    return NextResponse.json({ authors: [] });
  }
}
