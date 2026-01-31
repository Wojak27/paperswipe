import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchById } from '@/lib/papers';

export const runtime = 'nodejs';

// GET /api/papers/resolve?query=<openalexId|arxivId|doi>
// Resolves a paper identifier to full metadata
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const query = request.nextUrl.searchParams.get('query');
  if (!query || query.trim().length === 0) {
    return NextResponse.json({ error: 'Missing query parameter' }, { status: 400 });
  }

  try {
    // First try to find in our local works table
    const { data: localWork } = await supabase
      .from('works')
      .select('id, title, publication_date, openalex_data')
      .eq('id', query)
      .single();

    if (localWork && localWork.openalex_data) {
      const oaData = localWork.openalex_data as any;
      const authors = (oaData.authorships || [])
        .map((a: any) => a?.author?.display_name)
        .filter(Boolean);
      const categories = (oaData.topics || [])
        .map((t: any) => t?.display_name)
        .filter(Boolean);

      // Extract abstract from inverted index if available
      let abstract = '';
      if (oaData.abstract_inverted_index) {
        const abstractArray: string[] = [];
        for (const word in oaData.abstract_inverted_index) {
          const positions = oaData.abstract_inverted_index[word];
          positions.forEach((pos: number) => {
            abstractArray[pos] = word;
          });
        }
        abstract = abstractArray.join(' ');
      }

      // Build arXiv URL from locations or ID
      let absUrl = '';
      let pdfUrl = '';
      const locations = oaData.locations || [];
      for (const loc of locations) {
        if (loc.source?.display_name?.toLowerCase()?.includes('arxiv')) {
          absUrl = loc.landing_page_url || '';
          pdfUrl = loc.pdf_url || '';
          break;
        }
      }
      if (!absUrl && oaData.doi) {
        absUrl = `https://doi.org/${oaData.doi.replace('https://doi.org/', '')}`;
      }

      return NextResponse.json({
        id: localWork.id,
        title: localWork.title,
        abstract,
        authors,
        categories,
        published_at: localWork.publication_date,
        abs_url: absUrl,
        pdf_url: pdfUrl,
      });
    }

    // Fall back to OpenAlex API
    const paper = await fetchById(query);
    if (!paper) {
      return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    }

    const authors = (paper.authorships || [])
      .map((a: any) => a?.author?.display_name)
      .filter(Boolean);
    const categories = (paper.topics || [])
      .map((t: any) => t?.display_name)
      .filter(Boolean);

    let absUrl = '';
    let pdfUrl = '';
    const locations = (paper as any).locations || [];
    for (const loc of locations) {
      if (loc.source?.display_name?.toLowerCase()?.includes('arxiv')) {
        absUrl = loc.landing_page_url || '';
        pdfUrl = loc.pdf_url || '';
        break;
      }
    }
    if (!absUrl && (paper as any).doi) {
      absUrl = `https://doi.org/${(paper as any).doi.replace('https://doi.org/', '')}`;
    }

    return NextResponse.json({
      id: paper.id,
      title: paper.title,
      abstract: paper.abstract || '',
      authors,
      categories,
      published_at: paper.publication_date,
      abs_url: absUrl,
      pdf_url: pdfUrl,
    });
  } catch (error: any) {
    console.error('Error resolving paper:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to resolve paper' },
      { status: 500 }
    );
  }
}
