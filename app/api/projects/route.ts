import { NextRequest, NextResponse } from 'next/server';
import { createClientFromRequest } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET /api/projects - List user's projects
export async function GET(request: NextRequest) {
  const supabase = await createClientFromRequest(request);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { data: projects, error } = await supabase
      .from('projects')
      .select('id, name, is_default, created_at')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false }) // Default project first
      .order('created_at', { ascending: true });

    if (error) throw error;

    return NextResponse.json({ projects });
  } catch (error) {
    console.error('Error fetching projects:', error);
    return NextResponse.json(
      { error: 'Failed to fetch projects' },
      { status: 500 }
    );
  }
}

// POST /api/projects - Create new project
export async function POST(request: NextRequest) {
  const supabase = await createClientFromRequest(request);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name } = body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json(
        { error: 'Project name is required' },
        { status: 400 }
      );
    }

    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        name: name.trim(),
        is_default: false,
      })
      .select()
      .single();

    if (error) {
      // Handle constraint violations (e.g., project limit reached)
      if (error.message.includes('Free tier')) {
        return NextResponse.json(
          { error: error.message },
          { status: 402 } // Payment Required
        );
      }
      throw error;
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating project:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create project' },
      { status: 500 }
    );
  }
}
