import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { discoverKeywords } from '@/lib/blog/keyword-research';
import { normalizeKeyword } from '@/lib/blog/seo-utils';

/**
 * Blog Keyword Discovery Cron Job
 *
 * Runs daily at 1:00 AM UTC.
 * Scrapes Google Autocomplete for keyword ideas, scores them,
 * and queues the best ones for article generation.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  console.log('[Blog Keywords] Starting keyword discovery...');

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } },
    );

    // Discover new keywords from Google Autocomplete
    const suggestions = await discoverKeywords();

    console.log(`[Blog Keywords] Discovered ${suggestions.length} keyword suggestions`);

    // Get existing normalized keywords for dedup
    const { data: existing } = await supabase
      .from('blog_keywords')
      .select('normalized_keyword');

    const existingSet = new Set(
      (existing || []).map((r: { normalized_keyword: string }) => r.normalized_keyword),
    );

    // Filter out duplicates and queue new ones
    const newKeywords = suggestions.filter(
      (s) => !existingSet.has(s.normalizedKeyword),
    );

    if (newKeywords.length === 0) {
      console.log('[Blog Keywords] No new keywords to queue');
      return NextResponse.json({
        success: true,
        discovered: suggestions.length,
        new: 0,
      });
    }

    // Insert top keywords (limit to 20 per run to avoid flooding)
    const toInsert = newKeywords.slice(0, 20).map((s) => ({
      keyword: s.keyword,
      normalized_keyword: s.normalizedKeyword,
      source: s.source,
      seed_keyword: s.seedKeyword,
      priority_score: s.priorityScore,
      status: 'queued',
    }));

    const { error: insertError, data: inserted } = await supabase
      .from('blog_keywords')
      .insert(toInsert)
      .select('id');

    if (insertError) {
      console.error('[Blog Keywords] Insert error:', insertError);
      // Some may fail due to unique constraint — that's fine
    }

    const insertedCount = inserted?.length || 0;
    console.log(`[Blog Keywords] Queued ${insertedCount} new keywords`);

    // Auto-create generation jobs for top 3 keywords
    const { data: topKeywords } = await supabase
      .from('blog_keywords')
      .select('id')
      .eq('status', 'queued')
      .order('priority_score', { ascending: false })
      .limit(3);

    let jobsCreated = 0;
    for (const kw of topKeywords || []) {
      // Check no existing job for this keyword
      const { count } = await supabase
        .from('blog_generation_jobs')
        .select('*', { count: 'exact', head: true })
        .eq('keyword_id', kw.id)
        .not('status', 'eq', 'failed');

      if (count === 0) {
        await supabase.from('blog_generation_jobs').insert({
          keyword_id: kw.id,
          status: 'pending',
          steps_completed: [],
          total_tokens: 0,
          total_cost: 0,
          retry_count: 0,
        });
        jobsCreated++;
      }
    }

    console.log(`[Blog Keywords] Created ${jobsCreated} generation jobs`);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      discovered: suggestions.length,
      new: insertedCount,
      jobsCreated,
    });
  } catch (error) {
    console.error('[Blog Keywords] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 },
    );
  }
}
