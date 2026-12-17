import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readNoteContent, writeNoteContent, projectNotePath } from '@/lib/note-storage';
import { getAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET /api/projects/[id]/notes - Get all notes for a project
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify user owns this project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Get all notes for this project
    const { data: notes, error: notesError } = await supabase
      .from('project_notes')
      .select('id, project_id, user_id, title, storage_path, content, created_at, updated_at')
      .eq('project_id', params.id)
      .order('created_at', { ascending: false });

    if (notesError) throw notesError;

    // Resolve content from storage for each note
    const resolved = await Promise.all(
      (notes || []).map(async (note) => {
        let content = '';
        if (note.storage_path) {
          try {
            content = await readNoteContent(note.storage_path);
          } catch {
            console.error('[Project Notes] Failed to read storage for note:', note.id);
            content = '';
          }
        } else {
          // Backward compat: fall back to DB content during transition
          content = note.content || '';
        }
        return {
          id: note.id,
          project_id: note.project_id,
          user_id: note.user_id,
          title: note.title,
          content,
          created_at: note.created_at,
          updated_at: note.updated_at,
        };
      })
    );

    return NextResponse.json({ notes: resolved });
  } catch (error: any) {
    console.error('[Project Notes] Error fetching notes:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notes' },
      { status: 500 }
    );
  }
}

// POST /api/projects/[id]/notes - Create a new note
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify user owns this project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const body = await request.json();
    const { title = 'Untitled Note', content = '' } = body;

    if (!title || typeof title !== 'string') {
      return NextResponse.json(
        { error: 'Title is required' },
        { status: 400 }
      );
    }

    // Check subscription tier for free users
    const { data: profile } = await supabase
      .from('profiles')
      .select('subscription_tier')
      .eq('user_id', user.id)
      .single();

    const isPro = profile?.subscription_tier === 'pro' ||
                  profile?.subscription_tier === 'lifetime' ||
                  profile?.subscription_tier === 'ultra';

    // For free users, check if they already have a note for this project
    if (!isPro) {
      const { data: existingNotes } = await supabase
        .from('project_notes')
        .select('id')
        .eq('project_id', params.id)
        .eq('user_id', user.id);

      if ((existingNotes?.length || 0) >= 1) {
        return NextResponse.json(
          { error: 'Free users can only create 1 note per project. Upgrade to Pro for unlimited notes.' },
          { status: 402 }
        );
      }
    }

    // Insert the row (without content in DB)
    const admin = getAdminClient();
    const { data: note, error: noteError } = await admin
      .from('project_notes')
      .insert({
        project_id: params.id,
        user_id: user.id,
        title,
      })
      .select('id, project_id, user_id, title, created_at, updated_at')
      .single();

    if (noteError) throw noteError;

    // Write content to storage if non-empty
    let storagePath: string | null = null;
    if (content) {
      storagePath = projectNotePath(user.id, note.id);
      await writeNoteContent(storagePath, content);
      await admin
        .from('project_notes')
        .update({ storage_path: storagePath })
        .eq('id', note.id);
    }

    return NextResponse.json({
      note: { ...note, content },
    }, { status: 201 });
  } catch (error: any) {
    console.error('[Project Notes] Error creating note:', error);

    if (error.message?.includes('Free users can only create')) {
      return NextResponse.json(
        { error: error.message },
        { status: 402 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create note' },
      { status: 500 }
    );
  }
}
