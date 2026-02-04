import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface ProjectNote {
  id: string;
  project_id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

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
      .select('*')
      .eq('project_id', params.id)
      .order('created_at', { ascending: false });

    if (notesError) throw notesError;

    return NextResponse.json({ notes: notes || [] });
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

    // Create note
    const { data: note, error: noteError } = await supabase
      .from('project_notes')
      .insert({
        project_id: params.id,
        user_id: user.id,
        title,
        content,
      })
      .select()
      .single();

    if (noteError) throw noteError;

    return NextResponse.json({ note }, { status: 201 });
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
