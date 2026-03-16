import { NextResponse } from 'next/server';
import { runNextJob } from '@/lib/blog/article-agent';

// Allow up to 5 minutes for the full LangGraph pipeline
export const maxDuration = 300;

/**
 * Blog Article Generation Cron Job
 *
 * Runs every 15 minutes between 2-6 AM UTC.
 * Each invocation picks the next pending job and runs the full
 * LangGraph pipeline (plan → research → write → cite → illustrate → finalize).
 *
 * Vercel cron: Protected by CRON_SECRET header
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Blog Generate] Running full pipeline for next job...');

  try {
    const result = await runNextJob();

    if (!result.processed) {
      console.log('[Blog Generate] No pending jobs');
      return NextResponse.json({ success: true, message: 'No pending jobs' });
    }

    if (result.error) {
      console.error(`[Blog Generate] Pipeline failed for job ${result.jobId}:`, result.error);
    } else {
      console.log(`[Blog Generate] Pipeline completed for job ${result.jobId}`);
    }

    return NextResponse.json({
      success: !result.error,
      timestamp: new Date().toISOString(),
      ...result,
    });
  } catch (error) {
    console.error('[Blog Generate] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 },
    );
  }
}
