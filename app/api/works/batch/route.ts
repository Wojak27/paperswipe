import { NextRequest, NextResponse } from 'next/server';
import { fetchByIds, OpenAlexPaper } from '@/lib/openalex';

export const runtime = 'edge';

interface ReferenceWork {
  id: string;
  title: string;
  authors?: string;
  publication_year?: number;
  cited_by_count?: number;
  doi?: string;
}

// Transform OpenAlex paper to simplified reference work
function transformToReferenceWork(paper: OpenAlexPaper): ReferenceWork {
  // Get first 2-3 authors
  const authorNames = paper.authorships
    ?.slice(0, 3)
    .map(a => a.author?.display_name)
    .filter(Boolean);

  const authorsStr = authorNames?.length
    ? authorNames.join(', ') + (paper.authorships?.length > 3 ? ' et al.' : '')
    : undefined;

  return {
    id: paper.id,
    title: paper.title || paper.display_name || 'Unknown title',
    authors: authorsStr,
    publication_year: paper.publication_year,
    cited_by_count: paper.cited_by_count,
    doi: paper.doi?.replace('https://doi.org/', '') || undefined,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { ids } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: 'Missing or invalid ids array' },
        { status: 400 }
      );
    }

    // Limit to 50 IDs per request
    const limitedIds = ids.slice(0, 50);

    // Fetch papers from OpenAlex
    const papers = await fetchByIds(limitedIds);

    // Transform to simplified format
    const works = papers.map(transformToReferenceWork);

    // Sort by the original order of IDs
    const orderedWorks = limitedIds
      .map(id => {
        const normalizedId = id.startsWith('https://') ? id : `https://openalex.org/${id}`;
        return works.find(w => w.id === normalizedId || w.id === id);
      })
      .filter(Boolean) as ReferenceWork[];

    return NextResponse.json({ works: orderedWorks });
  } catch (error) {
    console.error('[API] Error fetching works batch:', error);
    return NextResponse.json(
      { error: 'Failed to fetch works' },
      { status: 500 }
    );
  }
}
