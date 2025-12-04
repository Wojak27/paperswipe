import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

export interface FetchLog {
  id: string;
  job_type: string;
  status: 'pending' | 'running' | 'success' | 'error';
  started_at: string;
  completed_at: string | null;
  papers_processed: number;
  papers_created: number;
  papers_updated: number;
  papers_skipped: number;
  error_message: string | null;
  details: Record<string, any> | null;
  duration_seconds: number | null;
  created_at: string;
}

// GET /api/admin/fetch-logs - Get recent fetch logs
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();

    const supabase = await createServiceClient();
    const { searchParams } = new URL(request.url);
    const jobType = searchParams.get('job_type');
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100);

    let query = supabase
      .from('fetch_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (jobType) {
      query = query.eq('job_type', jobType);
    }

    const { data, error } = await query;

    if (error) throw error;

    return NextResponse.json({ logs: data || [] });
  } catch (error: any) {
    console.error('[Admin Fetch Logs] Error:', error);

    if (error.message?.includes('not an admin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json(
      { error: 'Failed to fetch logs' },
      { status: 500 }
    );
  }
}

// POST /api/admin/fetch-logs - Create a new fetch log
export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    const supabase = await createServiceClient();
    const body = await request.json();

    const {
      job_type,
      status = 'pending',
      papers_processed = 0,
      papers_created = 0,
      papers_updated = 0,
      papers_skipped = 0,
      error_message = null,
      details = null,
    } = body;

    if (!job_type) {
      return NextResponse.json(
        { error: 'job_type is required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('fetch_logs')
      .insert({
        job_type,
        status,
        papers_processed,
        papers_created,
        papers_updated,
        papers_skipped,
        error_message,
        details,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ log: data }, { status: 201 });
  } catch (error: any) {
    console.error('[Admin Fetch Logs] Create error:', error);

    if (error.message?.includes('not an admin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json(
      { error: 'Failed to create log' },
      { status: 500 }
    );
  }
}

// PUT /api/admin/fetch-logs/[id] - Update a fetch log
export async function PUT(request: NextRequest) {
  try {
    await requireAdmin();

    const supabase = await createServiceClient();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Log ID is required' }, { status: 400 });
    }

    const body = await request.json();

    const { data, error } = await supabase
      .from('fetch_logs')
      .update(body)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ log: data });
  } catch (error: any) {
    console.error('[Admin Fetch Logs] Update error:', error);

    if (error.message?.includes('not an admin')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json(
      { error: 'Failed to update log' },
      { status: 500 }
    );
  }
}
