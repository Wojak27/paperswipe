import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';
import { cronLogger } from '@/lib/cron-logger';

/**
 * GET: Retrieve cron job logs
 * DELETE: Clear all logs
 * Admin-only endpoint
 */

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user || !(await isAdmin(user.id))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const jobName = searchParams.get('job');
    const limit = parseInt(searchParams.get('limit') || '50');

    const logs = jobName
      ? cronLogger.getJobLogs(jobName, limit)
      : cronLogger.getLogs(limit);

    return NextResponse.json({
      logs,
      totalLogs: logs.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error fetching cron logs:', error);
    return NextResponse.json(
      { error: 'Failed to fetch logs' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user || !(await isAdmin(user.id))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    cronLogger.clear();

    return NextResponse.json({
      success: true,
      message: 'Logs cleared',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error clearing cron logs:', error);
    return NextResponse.json(
      { error: 'Failed to clear logs' },
      { status: 500 }
    );
  }
}
