import { NextRequest, NextResponse } from 'next/server';
import { createClient, getAdminClient } from '@/lib/supabase/server';
import { readNoteContent, writeNoteContent, deleteNoteFile, projectNotePath } from '@/lib/note-storage';

export const runtime = 'nodejs';

// GET /api/projects/[id]/notes/[noteId] - Get a specific note
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string; noteId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: note, error: noteError } = await supabase
      .from('project_notes')
      .select('id, project_id, user_id, title, storage_path, content, created_at, updated_at')
      .eq('id', params.noteId)
      .eq('project_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (noteError || !note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Resolve content from storage
    let content = '';
    if (note.storage_path) {
      try {
        content = await readNoteContent(note.storage_path);
      } catch {
        console.error('[Project Notes] Failed to read storage for note:', note.id);
      }
    } else {
      content = note.content || '';
    }

    return NextResponse.json({
      note: {
        id: note.id,
        project_id: note.project_id,
        user_id: note.user_id,
        title: note.title,
        content,
        created_at: note.created_at,
        updated_at: note.updated_at,
      },
    });
  } catch (error: any) {
    console.error('[Project Notes] Error fetching note:', error);
    return NextResponse.json(
      { error: 'Failed to fetch note' },
      { status: 500 }
    );
  }
}

// PATCH /api/projects/[id]/notes/[noteId] - Update a note
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; noteId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { title, content } = body;

    if (title === undefined && content === undefined) {
      return NextResponse.json(
        { error: 'No fields to update' },
        { status: 400 }
      );
    }

    // Verify note exists and user owns it
    const { data: note, error: fetchError } = await supabase
      .from('project_notes')
      .select('id, storage_path')
      .eq('id', params.noteId)
      .eq('project_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    const admin = getAdminClient();

    // Write content to storage if provided
    if (content !== undefined) {
      const storagePath = note.storage_path || projectNotePath(user.id, params.noteId);
      await writeNoteContent(storagePath, content);

      // Set storage_path if this is the first write
      if (!note.storage_path) {
        await admin
          .from('project_notes')
          .update({ storage_path: storagePath })
          .eq('id', params.noteId);
      }
    }

    // Update title in DB if provided
    const dbUpdate: any = {};
    if (title !== undefined) dbUpdate.title = title;
    // Touch updated_at even for content-only updates
    dbUpdate.updated_at = new Date().toISOString();

    const { data: updatedNote, error: updateError } = await admin
      .from('project_notes')
      .update(dbUpdate)
      .eq('id', params.noteId)
      .select('id, project_id, user_id, title, storage_path, created_at, updated_at')
      .single();

    if (updateError) throw updateError;

    // Resolve content for response
    let resolvedContent = '';
    if (content !== undefined) {
      resolvedContent = content;
    } else if (updatedNote.storage_path) {
      try {
        resolvedContent = await readNoteContent(updatedNote.storage_path);
      } catch {
        console.error('[Project Notes] Failed to read storage for note:', updatedNote.id);
      }
    }

    return NextResponse.json({
      note: {
        id: updatedNote.id,
        project_id: updatedNote.project_id,
        user_id: updatedNote.user_id,
        title: updatedNote.title,
        content: resolvedContent,
        created_at: updatedNote.created_at,
        updated_at: updatedNote.updated_at,
      },
    });
  } catch (error: any) {
    console.error('[Project Notes] Error updating note:', error);
    return NextResponse.json(
      { error: 'Failed to update note' },
      { status: 500 }
    );
  }
}

// DELETE /api/projects/[id]/notes/[noteId] - Delete a note
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; noteId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify note exists and get storage_path
    const { data: note, error: fetchError } = await supabase
      .from('project_notes')
      .select('id, storage_path')
      .eq('id', params.noteId)
      .eq('project_id', params.id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Delete storage file if exists
    if (note.storage_path) {
      await deleteNoteFile(note.storage_path);
    }

    // Delete DB row
    const { error: deleteError } = await supabase
      .from('project_notes')
      .delete()
      .eq('id', params.noteId);

    if (deleteError) throw deleteError;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Project Notes] Error deleting note:', error);
    return NextResponse.json(
      { error: 'Failed to delete note' },
      { status: 500 }
    );
  }
}
