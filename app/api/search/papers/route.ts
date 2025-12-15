/**
 * Paper Search API
 *
 * GET /api/search/papers?q=query
 * Searches for papers in the database and arXiv
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { searchByKeyword } from '@/lib/papers';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q');

    if (!query || query.trim().length < 3) {
      return NextResponse.json({ papers: [] });
    }

    const supabase = await createClient();

    // First, search local database for papers
    const { data: localPapers } = await supabase
      .from('papers')
      .select('id, title, authors, published')
      .or(`title.ilike.%${query}%,id.ilike.%${query}%`)
      .limit(10);

    // If we have enough local results, return them
    if (localPapers && localPapers.length >= 5) {
      return NextResponse.json({
        papers: localPapers.map((p: any) => ({
          id: p.id,
          title: p.title,
          authors: p.authors,
          published: p.published,
          source: 'database',
        }))
      });
    }

    // Otherwise, search arXiv
    try {
      const arxivPapers = await searchByKeyword(query, undefined, 10);

      const combinedPapers = [
        ...(localPapers || []).map((p: any) => ({
          id: p.id,
          title: p.title,
          authors: p.authors,
          published: p.published,
          source: 'database',
        })),
        ...arxivPapers.map(p => ({
          id: p.id,
          title: p.title,
          authors: p.authors,
          published: p.published_at,
          source: 'arxiv',
        }))
      ];

      // Deduplicate by ID
      const seen = new Set<string>();
      const unique = combinedPapers.filter(p => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });

      return NextResponse.json({ papers: unique.slice(0, 10) });

    } catch (error) {
      console.error('[Paper Search] arXiv search failed:', error);
      // Return local results if arXiv fails
      return NextResponse.json({
        papers: (localPapers || []).map((p: any) => ({
          id: p.id,
          title: p.title,
          authors: p.authors,
          published: p.published,
          source: 'database',
        }))
      });
    }

  } catch (error) {
    console.error('[Paper Search] Error:', error);
    return NextResponse.json({ papers: [] });
  }
}
