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

    // Fetch all papers in project with relevant metadata
    const { data: projectPapers, error: papersError } = await supabase
      .from('project_papers')
      .select(`
        paper_id,
        papers (
          id,
          title,
          abstract,
          authors,
          categories,
          published_at,
          abs_url,
          pdf_url,
          year,
          venue,
          citation_count,
          semantic_scholar_id,
          doi
        )
      `)
      .eq('project_id', params.id)
      .order('created_at', { ascending: false });

    if (papersError) {
      console.error('Error fetching project papers:', papersError);
      throw papersError;
    }

    if (!projectPapers || projectPapers.length === 0) {
      return NextResponse.json(
        { error: 'No papers in project' },
        { status: 400 }
      );
    }

    // Transform papers to CitablePaper format
    const citablePapers: CitablePaper[] = projectPapers
      .filter((pp: any) => pp.papers) // Filter out any null papers
      .map((pp: any) => {
        const p = pp.papers;
        return {
          id: p.id,
          title: p.title,
          authors: p.authors || [],
          published_at: p.published_at,
          abs_url: p.abs_url,
          pdf_url: p.pdf_url || undefined,
          abstract: p.abstract || undefined,
          categories: p.categories || [],
          venue: p.venue || undefined,
          year: p.year || undefined,
          citation_count: p.citation_count || undefined,
          semantic_scholar_id: p.semantic_scholar_id || undefined,
          doi: p.doi || undefined,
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
  } catch (error: any) {
    console.error('Error exporting project citations:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to export citations' },
      { status: 500 }
    );
  }
}
