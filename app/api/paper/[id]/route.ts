import { NextRequest, NextResponse } from 'next/server';
import { DBPaper, fetchById } from '@/lib/papers';
import { extractCategories } from '@/lib/openalex';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();

    // Database record type - includes fields from papers table
    interface DBPaperRecord extends DBPaper {
      openalex_data?: Record<string, unknown>;
      published_at?: string;
    }

    // Try DB first
    const { data: dbPaper } = await supabase
      .from('papers')
      .select('*')
      .eq('id', id)
      .single() as { data: DBPaperRecord };

    if (dbPaper) {
      // Extract fields from openalex_data JSONB that may not be in the main record
      const openalexData = dbPaper.openalex_data ?? null;
      const enrichedPaper = {
        ...dbPaper,
        cited_by_count: openalexData?.cited_by_count ?? dbPaper.cited_by_count ?? 0,
        related_works: openalexData?.related_works ?? [],
        locations: openalexData?.locations ?? [],
        open_access: openalexData?.open_access ?? null,
        created_date: openalexData?.created_date ?? null,
        topics: openalexData?.topics ?? dbPaper.topics ?? [],
        publication_date: openalexData?.publication_date ?? dbPaper.published_at ?? dbPaper.publication_date,
        primary_location: openalexData?.primary_location ?? null,
        authorships: openalexData?.authorships ?? dbPaper.authorships ?? [],
      };

      return NextResponse.json(enrichedPaper, {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      });
    }

    const paper = await fetchById(id);
    if (!paper) {
      return NextResponse.json(
        { error: 'Paper not found' },
        { status: 404 }
      );
    }

    await supabase.from('papers').upsert({
      id: paper.id,
      version: 1,
      title: paper.title,
      abstract: paper.abstract,
      authorships: paper.authorships,
      categories: extractCategories(paper),
      published_at: paper.publication_date,
      pdf_url: paper.primary_location?.pdf_url || paper.open_access?.oa_url || '',
      abs_url: paper.id, // Using ID as abs_url if not explicitly available, or construct arxiv url
      code_url: null,
      preview_url: null,
      openalex_data: paper,
    });

    return NextResponse.json(paper, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Error in /api/paper/[id]:', error);
    return NextResponse.json(
      { error: 'Failed to fetch paper' },
      { status: 500 }
    );
  }
}
