import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest, getAdminClient } from '@/lib/supabase/server';
import { stripOpenAlexData } from '@/lib/openalex';
import { transformWorkToDBPaper } from '@/lib/papers';

export const runtime = 'nodejs';

/**
 * Extract short OpenAlex ID from full URL or return as-is if already short
 */
function extractShortId(id: string): string {
  return id.replace(/^https:\/\/openalex\.org\//, '');
}

// GET /api/projects/[id]/papers - Fetch all papers in a project
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClientFromRequest(request);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Verify project belongs to user
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id')
    .eq('id', params.id)
    .eq('user_id', user.id)
    .single();

  if (projectError || !project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 });
  }

  const { data: projectWorks } = await supabase
    .from('project_works')
    .select(`work_id, added_at, works (*)`)
    .eq('project_id', params.id)
    .order('added_at', { ascending: false });

  const papers = ((projectWorks as any[] | null) ?? [])
    .map((pw) => {
      if (!pw.works) return null;
      const paper = transformWorkToDBPaper(pw.works);
      return { ...paper, added_at: pw.added_at };
    })
    .filter(Boolean);

  return NextResponse.json({ papers });
}

// POST /api/projects/[id]/papers - Add paper to project
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClientFromRequest(request);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { paperId, paper, s2Data } = body;

    if (!paperId) {
      return NextResponse.json(
        { error: 'Paper ID is required' },
        { status: 400 }
      );
    }

    // Extract short ID from full OpenAlex URL
    const shortId = extractShortId(paperId);

    // Verify project belongs to user
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Use singleton admin client to bypass RLS since we've already verified ownership
    const supabaseAdmin = getAdminClient();

    // Ensure work exists in works table first (to satisfy foreign key constraint)
    if (paper) {
      // Merge S2 data into openalex_data for enriched storage
      const strippedData = stripOpenAlexData(paper);
      const enrichedData = s2Data
        ? { ...strippedData, s2: s2Data }
        : strippedData;

      // Use higher citation count between OpenAlex and S2
      const citedByCount = Math.max(
        paper.cited_by_count || 0,
        s2Data?.citationCount || 0
      );

      const { error: workError } = await supabaseAdmin
        .from('works')
        .upsert({
          id: shortId,
          doi: paper.doi || null,
          title: paper.title || 'Untitled',
          abstract: paper.abstract || null,
          publication_date: paper.publication_date || null,
          publication_year: paper.publication_year || null,
          type: paper.type || null,
          language: paper.language || null,
          cited_by_count: citedByCount,
          is_retracted: paper.is_retracted || false,
          is_oa: paper.open_access?.is_oa || false,
          oa_status: paper.open_access?.oa_status || null,
          oa_url: paper.open_access?.oa_url || null,
          pdf_url: paper.primary_location?.pdf_url || paper.open_access?.oa_url || null,
          openalex_data: enrichedData,
          last_updated_at: new Date().toISOString(),
        }, {
          onConflict: 'id'
        });

      if (workError) {
        console.error('Error upserting work:', workError);
        // Continue anyway - work might already exist
      }

      // Extract all junction table data in parallel (all idempotent with ON CONFLICT DO NOTHING)
      await Promise.all([
        supabaseAdmin.rpc('extract_work_authors', { p_work_id: shortId, p_openalex_data: paper }),
        supabaseAdmin.rpc('extract_work_sources', { p_work_id: shortId, p_openalex_data: paper }),
        supabaseAdmin.rpc('extract_work_references', { p_work_id: shortId, p_openalex_data: paper }),
        supabaseAdmin.rpc('extract_work_related', { p_work_id: shortId, p_openalex_data: paper }),
      ]);
    }

    // Add work to project (upsert to handle duplicates gracefully)
    const { error } = await supabaseAdmin
      .from('project_works')
      .upsert({
        project_id: params.id,
        work_id: shortId,
      }, {
        onConflict: 'project_id,work_id',
      });

    if (error) {
      console.error('Error adding work to project_works:', error);
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error adding paper to project:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to add paper to project' },
      { status: 500 }
    );
  }
}

// DELETE /api/projects/[id]/papers/[paperId] is handled by a separate route file
