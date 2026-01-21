import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { exportCitations, CitablePaper } from '@/lib/citation-formatter';

export const runtime = 'nodejs';

// GET /api/reading-list/[slug]/export - Export public reading list as citations
// Query params: format=bibtex|ris
export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  // Use service client to bypass RLS for public read
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  try {
    // Get format from query params
    const { searchParams } = new URL(request.url);
    const format = (searchParams.get('format') as 'bibtex' | 'ris') || 'bibtex';

    // Validate format
    if (!['bibtex', 'ris'].includes(format)) {
      return NextResponse.json(
        { error: 'Invalid format. Must be "bibtex" or "ris"' },
        { status: 400 }
      );
    }

    // Find public project by slug
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, is_public, slug')
      .eq('slug', params.slug)
      .eq('is_public', true)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Reading list not found' },
        { status: 404 }
      );
    }

    // Fetch all papers in project with relevant metadata
    const { data: projectPapers, error: papersError } = await supabase
      .from('project_papers')
      .select(`
        paper_id,
        papers (
          id,
          title,
          abstract,
          authorships,
          categories,
          published_at,
          abs_url,
          pdf_url,
          year,
          venue,
          citation_count,
          semantic_scholar_id,
          external_ids
        )
      `)
      .eq('project_id', project.id)
      .order('added_at', { ascending: false });

    if (papersError) {
      console.error('Error fetching project papers:', papersError);
      throw papersError;
    }

    if (!projectPapers || projectPapers.length === 0) {
      return NextResponse.json(
        { error: 'No papers in reading list' },
        { status: 400 }
      );
    }

    // Transform papers to CitablePaper format
    type ProjectPaperRow = {
      paper_id: string;
      papers: {
        id: string;
        title: string;
        abstract: string | null;
        authorships: Array<{ author?: { display_name?: string } }> | null;
        categories: string[] | null;
        published_at: string;
        abs_url: string;
        pdf_url: string | null;
        year: number | null;
        venue: string | null;
        citation_count: number | null;
        semantic_scholar_id: string | null;
        external_ids: { DOI?: string } | null;
      } | null;
    };

    const citablePapers: CitablePaper[] = (projectPapers as unknown as ProjectPaperRow[])
      .filter((pp) => pp.papers)
      .map((pp) => {
        const p = pp.papers!;
        // Extract author names from authorships structure
        const authors = (p.authorships || [])
          .map((a) => a?.author?.display_name)
          .filter(Boolean) as string[];
        return {
          id: p.id,
          title: p.title,
          authors,
          published_at: p.published_at,
          abs_url: p.abs_url,
          pdf_url: p.pdf_url || undefined,
          abstract: p.abstract || undefined,
          categories: p.categories || [],
          venue: p.venue || undefined,
          year: p.year || undefined,
          citation_count: p.citation_count || undefined,
          semantic_scholar_id: p.semantic_scholar_id || undefined,
          doi: p.external_ids?.DOI || undefined,
        } as CitablePaper;
      });

    if (citablePapers.length === 0) {
      return NextResponse.json(
        { error: 'No valid papers found in reading list' },
        { status: 400 }
      );
    }

    // Generate citations in requested format
    const { content, mimeType, filename } = exportCitations(
      citablePapers,
      format,
      project.name
    );

    // Return as downloadable file
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: unknown) {
    console.error('Error exporting reading list citations:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to export citations';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
