import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';

/**
 * Debug endpoint to manually trigger slate generation for current user
 *
 * GET /api/debug/generate-slate
 * Optional query params:
 * - date: date string (default: today)
 */
export async function GET(request: Request) {
  const supabase = await createClient();

  // Get authenticated user
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Not authenticated' },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];

  console.log(`[Debug] Generating slates for user ${user.id}, date ${date}`);

  try {
    // Get user's today interactions to exclude
    const { data: todayInteractions } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', user.id)
      .gte('created_at', new Date(date).toISOString());

    const excludeSet = new Set<string>(
      (todayInteractions || []).map((i: any) => i.paper_id)
    );

    console.log(`[Debug] Excluding ${excludeSet.size} papers from today's interactions`);

    // Generate slates
    await generateAndStoreSlates(user.id, date, supabase, excludeSet);

    // Fetch the generated slates to verify
    const { data: slates } = await supabase
      .from('user_slates')
      .select('mode, paper_ids')
      .eq('user_id', user.id)
      .eq('date', date);

    const results = slates?.map(s => ({
      mode: s.mode,
      paperCount: s.paper_ids?.length || 0,
      firstFewIds: s.paper_ids?.slice(0, 3) || [],
    }));

    return NextResponse.json({
      success: true,
      userId: user.id,
      date,
      excludedPapers: excludeSet.size,
      slates: results,
    });
  } catch (error) {
    console.error('[Debug] Error generating slates:', error);
    return NextResponse.json(
      {
        error: 'Failed to generate slates',
        message: String(error),
      },
      { status: 500 }
    );
  }
}
