import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// DELETE /api/projects/[id]/papers/[paperId] - Remove paper from project
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; paperId: string }> }
) {
  try {
    const { id: projectId, paperId } = await params;
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify project belongs to user
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Strip OpenAlex URL prefix if present
    const workId = paperId.replace(/^https:\/\/openalex\.org\//, '');

    const supabaseAdmin = getAdminClient();

    const { error } = await supabaseAdmin
      .from('project_works')
      .delete()
      .eq('project_id', projectId)
      .eq('work_id', workId);

    if (error) {
      console.error('Error removing paper from project:', error);
      throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error removing paper from project:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to remove paper' },
      { status: 500 }
    );
  }
}
