import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isAdmin } from '@/lib/admin';

/**
 * POST: Manually trigger a cron job
 * Admin-only endpoint
 */

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user || !(await isAdmin(user.id))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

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
      'ingest-biorxiv': '/api/jobs/ingest-biorxiv',
      'ingest-medrxiv': '/api/jobs/ingest-medrxiv',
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

    console.log(`[Admin] Manually triggering job: ${job} at ${jobUrl}`);

    // Trigger the job
    const method = job === 'ingest' ? 'POST' : 'GET';
    const response = await fetch(jobUrl, {
      method,
      headers: {
        'authorization': `Bearer ${process.env.CRON_SECRET || ''}`,
        'Content-Type': 'application/json',
      },
    });

    let result;
    try {
      result = await response.json();
    } catch {
      result = { raw: await response.text() };
    }

    // Handle specific error statuses
    if (response.status === 503) {
      return NextResponse.json({
        success: false,
        status: response.status,
        job,
        error: 'Service Unavailable',
        message: 'The job endpoint returned 503. This usually means the route is not deployed or not available. Please ensure the job route file exists and is deployed.',
        result,
        triggeredAt: new Date().toISOString(),
      }, { status: 503 });
    }

    return NextResponse.json({
      success: response.ok,
      status: response.status,
      job,
      result,
      triggeredAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Admin] Error triggering job:', error);
    return NextResponse.json(
      {
        error: 'Failed to trigger job',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
