import { NextRequest, NextResponse } from 'next/server';
import { cronLogger } from '@/lib/cron-logger';

/**
 * Debug endpoint for cron jobs
 *
 * GET: View recent cron job logs
 * POST: Manually trigger a cron job
 * DELETE: Clear logs
 *
 * Protected by CRON_SECRET for security
 */

export async function GET(request: NextRequest) {
  // Verify authorization
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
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
}

export async function POST(request: NextRequest) {
  // Verify authorization
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { job } = body;

    if (!job) {
      return NextResponse.json(
        { error: 'Missing job parameter' },
        { status: 400 }
      );
    }

    // Map of available jobs to their endpoints
    const jobEndpoints: Record<string, string> = {
      ingest: '/api/jobs/ingest',
      'generate-slates': '/api/jobs/generate-slates',
      'generate-embeddings': '/api/jobs/generate-embeddings',
      'update-stats': '/api/jobs/update-stats',
      slate: '/api/jobs/slate',
    };

    if (!jobEndpoints[job]) {
      return NextResponse.json(
        { error: `Unknown job: ${job}. Available jobs: ${Object.keys(jobEndpoints).join(', ')}` },
        { status: 400 }
      );
    }

    // Get the base URL
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const jobUrl = `${baseUrl}${jobEndpoints[job]}`;

    console.log(`[Debug] Manually triggering job: ${job} at ${jobUrl}`);

    // Trigger the job
    const method = job === 'ingest' ? 'POST' : 'GET';
    const response = await fetch(jobUrl, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.CRON_SECRET}`,
        'Content-Type': 'application/json',
      },
    });

    const result = await response.json();

    return NextResponse.json({
      success: response.ok,
      status: response.status,
      job,
      result,
      triggeredAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Debug] Error triggering job:', error);
    return NextResponse.json(
      {
        error: 'Failed to trigger job',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  // Verify authorization
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  cronLogger.clear();

  return NextResponse.json({
    success: true,
    message: 'Logs cleared',
    timestamp: new Date().toISOString(),
  });
}
