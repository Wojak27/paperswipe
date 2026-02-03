import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const workId = searchParams.get('workId');
  const projectId = searchParams.get('projectId');

  if (!workId) {
    return NextResponse.json({ error: 'workId is required' }, { status: 400 });
  }

  let query = supabase
    .from('chat_sessions')
    .select('messages, updated_at')
    .eq('user_id', user.id)
    .eq('work_id', workId);

  if (projectId) {
    query = query.eq('project_id', projectId);
  } else {
    query = query.is('project_id', null);
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    console.error('Error loading chat session:', error);
    return NextResponse.json({ error: 'Failed to load chat session' }, { status: 500 });
  }

  return NextResponse.json({
    messages: data?.messages ?? [],
    updatedAt: data?.updated_at ?? null,
  });
}

export async function PUT(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { workId, projectId, messages } = await request.json();

    if (!workId) {
      return NextResponse.json({ error: 'workId is required' }, { status: 400 });
    }

    if (!Array.isArray(messages)) {
      return NextResponse.json({ error: 'messages must be an array' }, { status: 400 });
    }

    const { error } = await supabase
      .from('chat_sessions')
      .upsert(
        {
          user_id: user.id,
          work_id: workId,
          project_id: projectId || null,
          messages,
        },
        {
          onConflict: 'user_id,work_id,project_id_key',
          ignoreDuplicates: false,
        }
      );

    if (error) {
      console.error('Error saving chat session:', error);
      return NextResponse.json({ error: 'Failed to save chat session' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in PUT /api/chat-sessions:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
