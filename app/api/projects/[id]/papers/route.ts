import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

// POST /api/projects/[id]/papers - Add paper to project
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { paperId, paper } = body;

    if (!paperId) {
      return NextResponse.json(
        { error: 'Paper ID is required' },
        { status: 400 }
      );
    }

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

    // Use service role client to bypass RLS since we've already verified ownership
    const supabaseAdmin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // Ensure paper exists in papers table first (to satisfy foreign key constraint)
    if (paper) {
      const { error: paperError } = await supabaseAdmin
        .from('papers')
        .upsert({
          id: paperId,
          version: paper.version || 1,
          title: paper.title,
          abstract: paper.abstract,
          authors: paper.authors,
          categories: paper.categories,
          published_at: paper.published_at,
          pdf_url: paper.pdf_url,
          abs_url: paper.abs_url,
          code_url: paper.code_url || null,
          preview_url: null,
        }, {
          onConflict: 'id'
        });

      if (paperError) {
        console.error('Error upserting paper:', paperError);
        // Continue anyway - paper might already exist
      }
    }

    // Add paper to project (upsert to handle duplicates gracefully)
    const { error } = await supabaseAdmin
      .from('project_papers')
      .upsert({
        project_id: params.id,
        paper_id: paperId,
      }, {
        onConflict: 'project_id,paper_id',
      });

    if (error) {
      console.error('Error adding paper to project_papers:', error);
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
