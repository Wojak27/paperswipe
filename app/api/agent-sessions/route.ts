import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// GET - List all agent sessions for a project
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');

  if (!projectId) {
    return NextResponse.json({ error: 'projectId is required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('agent_sessions')
    .select('id, title, messages, summary, created_at, updated_at')
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .order('updated_at', { ascending: false });

  if (error) {
    console.error('[AgentSessions] Error listing sessions:', error);
    return NextResponse.json({ error: 'Failed to list sessions' }, { status: 500 });
  }

  const sessions = (data || []).map(s => ({
    id: s.id,
    title: s.title,
    messages: Array.isArray(s.messages) ? s.messages : [],
    messageCount: Array.isArray(s.messages) ? s.messages.length : 0,
    summary: s.summary,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
  }));

  return NextResponse.json({ sessions });
}

// POST - Create a new agent session
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { projectId, title, summary } = await request.json() as {
    projectId: string;
    title?: string;
    summary?: string;
  };

  if (!projectId) {
    return NextResponse.json({ error: 'projectId is required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('agent_sessions')
    .insert({
      user_id: user.id,
      project_id: projectId,
      title: title || 'New conversation',
      summary: summary || null,
      messages: [],
    })
    .select('id, title, summary, created_at, updated_at')
    .single();

  if (error) {
    console.error('[AgentSessions] Error creating session:', error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }

  return NextResponse.json({ session: data });
}

// PUT - Update an existing agent session
export async function PUT(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { sessionId, messages, title } = await request.json() as {
    sessionId: string;
    messages?: Array<{ role: string; content: string }>;
    title?: string;
  };

  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};
  if (messages !== undefined) updateData.messages = messages;
  if (title !== undefined) updateData.title = title;

  const { error } = await supabase
    .from('agent_sessions')
    .update(updateData)
    .eq('id', sessionId)
    .eq('user_id', user.id);

  if (error) {
    console.error('[AgentSessions] Error updating session:', error);
    return NextResponse.json({ error: 'Failed to update session' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

// DELETE - Delete an agent session
export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { sessionId } = await request.json() as { sessionId: string };

  if (!sessionId) {
    return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
  }

  const { error } = await supabase
    .from('agent_sessions')
    .delete()
    .eq('id', sessionId)
    .eq('user_id', user.id);

  if (error) {
    console.error('[AgentSessions] Error deleting session:', error);
    return NextResponse.json({ error: 'Failed to delete session' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
