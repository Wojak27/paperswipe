import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

// POST /api/projects/fork - Fork a public reading list to user's projects
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { sourceProjectId } = body;

    if (!sourceProjectId) {
      return NextResponse.json({ error: 'Source project ID required' }, { status: 400 });
    }

    // Use service client to read public project
    const supabaseAdmin = createServiceClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );

    // Verify source project is public
    const { data: sourceProject, error: sourceError } = await supabaseAdmin
      .from('projects')
      .select('id, name, is_public')
      .eq('id', sourceProjectId)
      .eq('is_public', true)
      .single();

    if (sourceError || !sourceProject) {
      return NextResponse.json({ error: 'Source project not found or not public' }, { status: 404 });
    }

    // Get works from source project
    const { data: sourceWorks } = await supabaseAdmin
      .from('project_works')
      .select('work_id')
      .eq('project_id', sourceProjectId);

    // Create new project for user
    const newProjectName = `${sourceProject.name} (Forked)`;
    const { data: newProject, error: createError } = await supabase
      .from('projects')
      .insert({
        user_id: user.id,
        name: newProjectName,
        is_default: false,
      })
      .select()
      .single();

    if (createError) {
      if (createError.message.includes('Free tier')) {
        return NextResponse.json({ error: createError.message }, { status: 402 });
      }
      throw createError;
    }

    // Copy works to new project using service client to bypass RLS
    if (sourceWorks && sourceWorks.length > 0) {
      const workInserts = sourceWorks.map((sw) => ({
        project_id: newProject.id,
        work_id: sw.work_id,
      }));

      const { error: insertError } = await supabaseAdmin
        .from('project_works')
        .insert(workInserts);

      if (insertError) {
        console.error('Error copying works:', insertError);
        // Don't fail the whole operation, project was created
      }
    }

    return NextResponse.json({
      project: newProject,
      paperCount: sourceWorks?.length || 0,
    }, { status: 201 });
  } catch (error: unknown) {
    console.error('Error forking project:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to fork project';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
