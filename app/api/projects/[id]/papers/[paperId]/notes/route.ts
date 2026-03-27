import { NextRequest, NextResponse } from 'next/server';
import { createClient, getAdminClient } from '@/lib/supabase/server';
import { readNoteContent, writeNoteContent, deleteNoteFile, paperNotePath } from '@/lib/note-storage';

export const runtime = 'nodejs';

// GET /api/projects/[id]/papers/[paperId]/notes - Get note for a specific paper
export async function GET(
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

    // Verify user has access to this project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Get note for this paper
    const { data: note, error: noteError } = await supabase
      .from('paper_notes')
      .select('id, user_id, project_id, work_id, storage_path, content, created_at, updated_at')
      .eq('user_id', user.id)
      .eq('project_id', projectId)
      .eq('work_id', paperId)
      .single();

    // Not found is OK - just return null
    if (noteError && noteError.code !== 'PGRST116') {
      throw noteError;
    }

    if (!note) {
      return NextResponse.json({ note: null });
    }

    // Resolve content from storage
    let content = '';
    if (note.storage_path) {
      try {
        content = await readNoteContent(note.storage_path);
      } catch {
        console.error('[Paper Notes] Failed to read storage for note:', note.id);
      }
    } else {
      content = note.content || '';
    }

    return NextResponse.json({
      note: {
        id: note.id,
        user_id: note.user_id,
        project_id: note.project_id,
        work_id: note.work_id,
        content,
        created_at: note.created_at,
        updated_at: note.updated_at,
      },
    });
  } catch (error: any) {
    console.error('[Paper Notes] Error fetching note:', error);
    return NextResponse.json(
      { error: 'Failed to fetch note' },
      { status: 500 }
    );
  }
}

// PUT /api/projects/[id]/papers/[paperId]/notes - Create or update note for a paper
export async function PUT(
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

    // Verify user has access to this project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const body = await request.json();
    const { content } = body;

    if (typeof content !== 'string') {
      return NextResponse.json(
        { error: 'Content is required' },
        { status: 400 }
      );
    }

    const admin = getAdminClient();

    // Upsert the DB row (without content)
    const { data: note, error: noteError } = await admin
      .from('paper_notes')
      .upsert(
        {
          user_id: user.id,
          project_id: projectId,
          work_id: paperId,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'user_id,project_id,work_id',
        }
      )
      .select('id, user_id, project_id, work_id, storage_path, created_at, updated_at')
      .single();

    if (noteError) throw noteError;

    // Write content to storage
    const storagePath = note.storage_path || paperNotePath(user.id, projectId, paperId);
    await writeNoteContent(storagePath, content);

    // Update storage_path if not set yet
    if (!note.storage_path) {
      await admin
        .from('paper_notes')
        .update({ storage_path: storagePath })
        .eq('id', note.id);
    }

    return NextResponse.json({
      note: {
        id: note.id,
        user_id: note.user_id,
        project_id: note.project_id,
        work_id: note.work_id,
        content,
        created_at: note.created_at,
        updated_at: note.updated_at,
      },
    });
  } catch (error: any) {
    console.error('[Paper Notes] Error saving note:', error);
    return NextResponse.json(
      { error: 'Failed to save note' },
      { status: 500 }
    );
  }
}

// DELETE /api/projects/[id]/papers/[paperId]/notes - Delete note for a paper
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

    // Fetch the note to get storage_path before deleting
    const { data: note } = await supabase
      .from('paper_notes')
      .select('id, storage_path')
      .eq('user_id', user.id)
      .eq('project_id', projectId)
      .eq('work_id', paperId)
      .single();

    // Delete storage file if exists
    if (note?.storage_path) {
      await deleteNoteFile(note.storage_path);
    }

    // Delete the DB row
    const { error: deleteError } = await supabase
      .from('paper_notes')
      .delete()
      .eq('user_id', user.id)
      .eq('project_id', projectId)
      .eq('work_id', paperId);

    if (deleteError) throw deleteError;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Paper Notes] Error deleting note:', error);
    return NextResponse.json(
      { error: 'Failed to delete note' },
      { status: 500 }
    );
  }
}
