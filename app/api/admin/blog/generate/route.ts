import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createGenerationJob, processOneStep } from '@/lib/blog/article-generator';
import { createClient } from '@supabase/supabase-js';
import { normalizeKeyword } from '@/lib/blog/seo-utils';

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

  // Mode 1: Generate from an existing keyword ID
  if (body.keywordId && !body.runAll) {
    try {
      const jobId = await createGenerationJob(body.keywordId, body.model);
      return NextResponse.json({ jobId }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  // Mode 2: Create keyword + job + run one step (called repeatedly from the client)
  if (body.keyword && body.step === 'create') {
    try {
      const supabase = getAdminClient();
      const normalized = normalizeKeyword(body.keyword);

      // Upsert keyword (reuse existing if normalized form already exists)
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

      // Create generation job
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

  // Mode 3: Run one step of an existing job
  if (body.step === 'run') {
    try {
      const result = await processOneStep();
      return NextResponse.json(result);
    } catch (error) {
      console.error('[BlogGenerate] Step run error:', error);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : String(error) },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ error: 'Invalid request. Provide keywordId or keyword+step.' }, { status: 400 });
}
