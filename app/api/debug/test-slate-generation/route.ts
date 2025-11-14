import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateSlatesForUser } from '@/lib/slate-generator';

/**
 * Debug endpoint to test slate generation with detailed logging
 *
 * GET /api/debug/test-slate-generation
 */
export async function GET() {
  const supabase = await createClient();

  // Get authenticated user
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401 }
    );
  }

  console.log(`[Test] Starting slate generation test for user ${user.id}`);

  try {
    // Check interactions
    const { data: interactions, count: interactionCount } = await supabase
      .from('interactions')
      .select('*', { count: 'exact' })
      .eq('user_id', user.id);

    console.log(`[Test] User has ${interactionCount || 0} total interactions`);

    // Check recent papers in DB
    const cutoffDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: recentPapers, count: recentCount } = await supabase
      .from('papers')
      .select('id, title, categories, published_at', { count: 'exact' })
      .gte('published_at', cutoffDate)
      .limit(10);

    console.log(`[Test] Found ${recentCount || 0} papers from last 7 days`);
    console.log(`[Test] Sample papers:`, recentPapers?.slice(0, 3).map(p => ({
      id: p.id,
      published: p.published_at,
      categories: p.categories,
    })));

    // Try to generate slates
    console.log(`[Test] Calling generateSlatesForUser...`);
    const slates = await generateSlatesForUser(user.id, supabase);

    console.log(`[Test] Generation complete:`);
    console.log(`[Test] - NEW mode: ${slates.new.length} papers`);
    console.log(`[Test] - RELEVANT mode: ${slates.relevant.length} papers`);
    console.log(`[Test] - SMART mode: ${slates.smart?.length || 0} papers`);

    return NextResponse.json({
      userId: user.id,
      interactions: interactionCount || 0,
      recentPapersInDB: recentCount || 0,
      samplePapers: recentPapers?.slice(0, 3),
      slates: {
        new: {
          count: slates.new.length,
          firstFew: slates.new.slice(0, 5),
        },
        relevant: {
          count: slates.relevant.length,
          firstFew: slates.relevant.slice(0, 5),
        },
        smart: slates.smart ? {
          count: slates.smart.length,
          firstFew: slates.smart.slice(0, 5),
        } : null,
      },
    });
  } catch (error) {
    console.error('[Test] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to test slate generation',
        message: String(error),
        stack: error instanceof Error ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}
