import { NextResponse } from 'next/server';
import { processOneStep } from '@/lib/blog/article-generator';

/**
 * Blog Article Generation Cron Job
 *
 * Runs every 15 minutes between 2-6 AM UTC.
 * Each invocation processes ONE step of ONE article generation job.
 * Steps: pending → outline → writing → citations → images → review → completed
 *
 * Vercel cron: Protected by CRON_SECRET header
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Blog Generate] Processing one step...');

  try {
    const result = await processOneStep();

    if (!result.processed) {
      console.log('[Blog Generate] No jobs to process');
      return NextResponse.json({ success: true, message: 'No pending jobs' });
    }

    if (result.error) {
      console.error(`[Blog Generate] Step ${result.step} failed for job ${result.jobId}:`, result.error);
    } else {
      console.log(`[Blog Generate] Completed step ${result.step} for job ${result.jobId}`);
    }

    return NextResponse.json({
      success: true,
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
