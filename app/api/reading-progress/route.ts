import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

// GET /api/reading-progress?workIds=id1,id2,...
// Batch-fetch reading progress for multiple papers
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const workIdsParam = request.nextUrl.searchParams.get('workIds');
  if (!workIdsParam) {
    return NextResponse.json({ error: 'workIds parameter required' }, { status: 400 });
  }

  try {
    const workIds = workIdsParam.split(',').filter(Boolean);

    const { data, error } = await supabase
      .from('reading_progress')
      .select('work_id, max_page_reached, total_pages, current_page')
      .eq('user_id', user.id)
      .in('work_id', workIds);

    if (error) {
      console.error('Error fetching reading progress:', error);
      return NextResponse.json({ progress: [] });
    }

    return NextResponse.json({ progress: data || [] });
  } catch (error) {
    console.error('Error in GET /api/reading-progress:', error);
    return NextResponse.json({ progress: [] });
  }
}

// PUT /api/reading-progress
// Upsert reading progress for a single paper
export async function PUT(request: NextRequest) {
  const supabase = await createClient();

  try {
    const { workId, currentPage, totalPages } = await request.json();

    if (!workId || !currentPage || !totalPages) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const { error } = await supabase.rpc('upsert_reading_progress', {
      p_work_id: workId,
      p_current_page: currentPage,
      p_total_pages: totalPages,
    });

    if (error) {
      console.error('Error saving reading progress:', error);
      return NextResponse.json({ error: 'Failed to save' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in PUT /api/reading-progress:', error);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
