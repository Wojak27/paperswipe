import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// POST /api/projects/paper-status - Check which papers are in the user's projects
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { workIds } = await request.json();

    if (!Array.isArray(workIds) || workIds.length === 0) {
      return NextResponse.json({ paperMap: {} });
    }

    // Get all user's projects
    const { data: projects, error: projectsError } = await supabase
      .from('projects')
      .select('id, name')
      .eq('user_id', user.id);

    if (projectsError) throw projectsError;
    if (!projects || projects.length === 0) {
      return NextResponse.json({ paperMap: {} });
    }

    const projectIds = projects.map((p) => p.id);
    const projectNameMap = Object.fromEntries(projects.map((p) => [p.id, p.name]));

    // Get all project_works matching the given work IDs in user's projects
    const { data: projectWorks, error: worksError } = await supabase
      .from('project_works')
      .select('project_id, work_id')
      .in('project_id', projectIds)
      .in('work_id', workIds);

    if (worksError) throw worksError;

    // Build map: workId -> { projectNames: string[], projects: { id, name }[] }
    const paperMap: Record<string, { projectNames: string[]; projects: { id: string; name: string }[] }> = {};

    for (const pw of projectWorks || []) {
      if (!paperMap[pw.work_id]) {
        paperMap[pw.work_id] = { projectNames: [], projects: [] };
      }
      const name = projectNameMap[pw.project_id];
      if (name && !paperMap[pw.work_id].projectNames.includes(name)) {
        paperMap[pw.work_id].projectNames.push(name);
        paperMap[pw.work_id].projects.push({ id: pw.project_id, name });
      }
    }

    return NextResponse.json({ paperMap });
  } catch (error: unknown) {
    console.error('Error checking paper status:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to check paper status';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
