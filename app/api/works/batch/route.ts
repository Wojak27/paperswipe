import { NextRequest, NextResponse } from 'next/server';
import { fetchByIds, OpenAlexPaper } from '@/lib/openalex';
import { createClient } from '@/lib/supabase/server';
import { transformWorkToDBPaper, convertOpenAlexToPaper } from '@/lib/papers';

export const runtime = 'nodejs';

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
    const { ids, full = false } = body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: 'Missing or invalid ids array' },
        { status: 400 }
      );
    }

    // Full mode: return DBPaper format with DB-first lookup (for deck snapshot restoration)
    if (full) {
      const limitedIds = ids.slice(0, 500);
      const supabase = await createClient();

      // 1. Check works table first
      const { data: dbWorks } = await supabase
        .from('works')
        .select('*')
        .in('id', limitedIds);

      const foundIds = new Set((dbWorks || []).map(w => w.id));
      const missingIds = limitedIds.filter(id => !foundIds.has(id));

      // 2. Fetch missing from OpenAlex
      let oaPapers: OpenAlexPaper[] = [];
      if (missingIds.length > 0) {
        console.log(`[WorksBatch] Fetching ${missingIds.length} missing papers from OpenAlex`);
        oaPapers = await fetchByIds(missingIds);
      }

      // 3. Build paper map keyed by ID
      const paperMap = new Map<string, any>();

      for (const work of (dbWorks || [])) {
        paperMap.set(work.id, transformWorkToDBPaper(work));
      }

      for (const paper of oaPapers) {
        const shortId = paper.id.replace('https://openalex.org/', '');
        paperMap.set(shortId, convertOpenAlexToPaper(paper));
        // Also map the full URL form
        paperMap.set(paper.id, convertOpenAlexToPaper(paper));
      }

      // 4. Return in requested order
      const orderedPapers = limitedIds
        .map(id => paperMap.get(id))
        .filter(Boolean);

      return NextResponse.json({ papers: orderedPapers });
    }

    // Simple mode: return simplified ReferenceWork format (existing behavior)
    const limitedIds = ids.slice(0, 50);
    const papers = await fetchByIds(limitedIds);
    const works = papers.map(transformToReferenceWork);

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
