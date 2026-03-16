import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createGenerationJob, runArticlePipeline, runNextJob } from '@/lib/blog/article-agent';
import { createClient } from '@supabase/supabase-js';
import { normalizeKeyword } from '@/lib/blog/seo-utils';

// Allow up to 5 minutes for the full LangGraph pipeline
export const maxDuration = 300;

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** POST /api/admin/blog/generate — Generate an article from a keyword. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();

  // Mode 1: Create job from an existing keyword ID (fast — returns immediately)
  if (body.keywordId && !body.step) {
    try {
      const supabase = getAdminClient();
      const jobId = await createGenerationJob(body.keywordId, body.model);
      await supabase
        .from('blog_keywords')
        .update({ status: 'generating' })
        .eq('id', body.keywordId);

      return NextResponse.json({ jobId }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  // Mode 2: Create keyword + job (fast — returns immediately)
  if (body.keyword && body.step === 'create') {
    try {
      const supabase = getAdminClient();
      const normalized = normalizeKeyword(body.keyword);

      const { data: kw, error: kwError } = await supabase
        .from('blog_keywords')
        .upsert({
          keyword: body.keyword,
          normalized_keyword: normalized,
          source: 'manual',
          priority_score: 1.0,
          status: 'queued',
        }, { onConflict: 'normalized_keyword' })
        .select('id')
        .single();

      if (kwError) {
        console.error('[BlogGenerate] Keyword upsert error:', kwError);
        return NextResponse.json({ error: kwError.message }, { status: 500 });
      }

      const jobId = await createGenerationJob(kw.id, body.model);

      return NextResponse.json({ jobId, keywordId: kw.id });
    } catch (error) {
      console.error('[BlogGenerate] Create error:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  // Mode 3: Run a specific job by ID (long-running — runs full LangGraph pipeline)
  if (body.step === 'run' && body.jobId) {
    try {
      const result = await runArticlePipeline(body.jobId);
      return NextResponse.json(result);
    } catch (error) {
      console.error('[BlogGenerate] Pipeline error:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  // Mode 4: Run next pending job (used by cron)
  if (body.step === 'run') {
    try {
      const result = await runNextJob();
      return NextResponse.json(result);
    } catch (error) {
      console.error('[BlogGenerate] Run error:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ error: 'Invalid request. Provide keywordId or keyword+step.' }, { status: 400 });
}

/** DELETE /api/admin/blog/generate — Cancel an in-progress generation job. */
export async function DELETE(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { keywordId } = await request.json();
  if (!keywordId) {
    return NextResponse.json({ error: 'keywordId is required' }, { status: 400 });
  }

  const supabase = getAdminClient();

  const { data: jobs, error: findError } = await supabase
    .from('blog_generation_jobs')
    .select('id')
    .eq('keyword_id', keywordId)
    .not('status', 'in', '("completed","failed")');

  if (findError) {
    return NextResponse.json({ error: findError.message }, { status: 500 });
  }

  if (jobs && jobs.length > 0) {
    const { error: updateError } = await supabase
      .from('blog_generation_jobs')
      .update({ status: 'failed', error_message: 'Cancelled by admin' })
      .in('id', jobs.map((j) => j.id));

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }
  }

  await supabase
    .from('blog_keywords')
    .update({ status: 'queued' })
    .eq('id', keywordId);

  return NextResponse.json({ success: true, cancelledJobs: jobs?.length || 0 });
}
