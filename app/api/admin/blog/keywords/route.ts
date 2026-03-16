import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/admin';
import { normalizeKeyword } from '@/lib/blog/seo-utils';

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** GET /api/admin/blog/keywords — List keywords with optional status filter. */
export async function GET(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');

  const supabase = getAdminClient();

  let query = supabase
    .from('blog_keywords')
    .select('*')
    .order('priority_score', { ascending: false });

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query.limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Fetch latest generation job for each keyword
  const keywordIds = (data || []).map((k: { id: string }) => k.id);
  const jobsByKeyword: Record<string, any> = {};

  if (keywordIds.length > 0) {
    const { data: jobs } = await supabase
      .from('blog_generation_jobs')
      .select('id, keyword_id, status, model, steps_completed, error_message, total_tokens, total_cost, created_at')
      .in('keyword_id', keywordIds)
      .order('created_at', { ascending: false });

    // Keep only the latest job per keyword
    for (const job of jobs || []) {
      if (!jobsByKeyword[job.keyword_id]) {
        jobsByKeyword[job.keyword_id] = job;
      }
    }
  }

  const enriched = (data || []).map((kw: any) => ({
    ...kw,
    job: jobsByKeyword[kw.id] || null,
  }));

  return NextResponse.json({ keywords: enriched });
}

/** POST /api/admin/blog/keywords — Add a keyword manually. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  if (!body.keyword) {
    return NextResponse.json({ error: 'keyword is required' }, { status: 400 });
  }

  const supabase = getAdminClient();
  const normalized = normalizeKeyword(body.keyword);

  const { data, error } = await supabase
    .from('blog_keywords')
    .insert({
      keyword: body.keyword,
      normalized_keyword: normalized,
      source: 'manual',
      priority_score: body.priority_score || 0.5,
      status: 'queued',
      category: body.category || null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ keyword: data }, { status: 201 });
}

/** PATCH /api/admin/blog/keywords — Bulk update keyword statuses. */
export async function PATCH(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  if (!body.ids || !body.status) {
    return NextResponse.json({ error: 'ids and status are required' }, { status: 400 });
  }

  const supabase = getAdminClient();

  const { error } = await supabase
    .from('blog_keywords')
    .update({ status: body.status })
    .in('id', body.ids);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, updated: body.ids.length });
}
