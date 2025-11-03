import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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
    const { paperId } = body;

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

    // Add paper to project (upsert to handle duplicates gracefully)
    const { error } = await supabase
      .from('project_papers')
      .upsert({
        project_id: params.id,
        paper_id: paperId,
      }, {
        onConflict: 'project_id,paper_id',
      });

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error adding paper to project:', error);
    return NextResponse.json(
      { error: 'Failed to add paper to project' },
      { status: 500 }
    );
  }
}

// DELETE /api/projects/[id]/papers/[paperId] is handled by a separate route file
