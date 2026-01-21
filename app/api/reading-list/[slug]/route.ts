import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

// GET /api/reading-list/[slug] - Fetch public reading list (no auth required)
// Returns reading list metadata and paper IDs only - client fetches full paper data
export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  // Use service client to bypass RLS for public read
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  try {
    // Find public project by slug (globally unique)
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, is_public, slug, created_at, user_id')
      .eq('slug', params.slug)
      .eq('is_public', true)
      .single();

    if (projectError || !project) {
      return NextResponse.json({ error: 'Reading list not found' }, { status: 404 });
    }

    // Get the author's profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, username')
      .eq('user_id', project.user_id)
      .single();

    // Fetch only paper IDs from project_papers
    const { data: projectPapers, error: papersError } = await supabase
      .from('project_papers')
      .select('paper_id')
      .eq('project_id', project.id)
      .order('added_at', { ascending: false });

    if (papersError) throw papersError;

    const paperIds = projectPapers?.map((pp) => pp.paper_id) || [];

    return NextResponse.json({
      readingList: {
        id: project.id,
        name: project.name,
        slug: project.slug,
        createdAt: project.created_at,
        paperCount: paperIds.length,
        author: {
          username: profile?.username || null,
          displayName: profile?.display_name || null,
        },
      },
      paperIds,
    });
  } catch (error: unknown) {
    console.error('Error fetching reading list:', error);
    const errorMessage = error instanceof Error ? error.message : 'Failed to fetch reading list';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
