import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { exportCitations, CitablePaper } from '@/lib/citation-formatter';

export const runtime = 'nodejs';

// GET /api/projects/[id]/export - Export project papers as citations
// Query params: format=bibtex|ris
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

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

    // Verify project belongs to user
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Fetch all works in project with relevant metadata
    const { data: projectWorks, error: worksError } = await supabase
      .from('project_works')
      .select(`
        work_id,
        works (
          id,
          title,
          abstract,
          doi,
          publication_date,
          publication_year,
          cited_by_count,
          pdf_url,
          openalex_data
        )
      `)
      .eq('project_id', params.id)
      .order('added_at', { ascending: false });

    if (worksError) {
      console.error('Error fetching project works:', worksError);
      throw worksError;
    }

    if (!projectWorks || projectWorks.length === 0) {
      return NextResponse.json(
        { error: 'No papers in project' },
        { status: 400 }
      );
    }

    // Transform works to CitablePaper format
    type ProjectWorkRow = {
      work_id: string;
      works: {
        id: string;
        title: string;
        abstract: string | null;
        doi: string | null;
        publication_date: string | null;
        publication_year: number | null;
        cited_by_count: number | null;
        pdf_url: string | null;
        openalex_data: any;
      } | null;
    };

    const citablePapers: CitablePaper[] = (projectWorks as unknown as ProjectWorkRow[])
      .filter((pw) => pw.works)
      .map((pw) => {
        const w = pw.works!;
        const openalexData = w.openalex_data || {};
        // Extract author names from openalex_data.authorships
        const authors = (openalexData.authorships || [])
          .map((a: any) => a?.author?.display_name)
          .filter(Boolean) as string[];
        // Extract topics/categories
        const categories = (openalexData.topics || [])
          .map((t: any) => t?.display_name)
          .filter(Boolean) as string[];
        // Get venue from primary_location
        const venue = openalexData.primary_location?.source?.display_name || undefined;
        // Get abstract URL
        const abs_url = openalexData.id || `https://openalex.org/${w.id}`;

        return {
          id: w.id,
          title: w.title,
          authors,
          published_at: w.publication_date || '',
          abs_url,
          pdf_url: w.pdf_url || undefined,
          abstract: w.abstract || undefined,
          categories,
          venue,
          year: w.publication_year || undefined,
          citation_count: w.cited_by_count || undefined,
          doi: w.doi || undefined,
        } as CitablePaper;
      });

    if (citablePapers.length === 0) {
      return NextResponse.json(
        { error: 'No valid papers found in project' },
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
    console.error('Error exporting project citations:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to export citations';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
