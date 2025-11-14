import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to view current user's slates
 *
 * GET /api/debug/view-slates?date=2025-11-13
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

  try {
    // Get user's slates for the date
    const { data: slates, error } = await supabase
      .from('user_slates')
      .select('*')
      .eq('user_id', user.id)
      .eq('date', date);

    if (error) {
      throw error;
    }

    // Get user's interactions count
    const { count: interactionCount } = await supabase
      .from('interactions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    // Get user's categories from recent interactions
    const { data: recentInteractions } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', user.id)
      .in('action', ['hot', 'bookmark'])
      .limit(10);

    const paperIds = (recentInteractions || []).map(i => i.paper_id);

    let userCategories: string[] = [];
    if (paperIds.length > 0) {
      const { data: papers } = await supabase
        .from('papers')
        .select('categories')
        .in('id', paperIds);

      userCategories = Array.from(
        new Set((papers || []).flatMap(p => p.categories))
      );
    }

    return NextResponse.json({
      userId: user.id,
      date,
      totalInteractions: interactionCount || 0,
      userCategories,
      slates: slates?.map(s => ({
        mode: s.mode,
        paperCount: s.paper_ids?.length || 0,
        firstThreePaperIds: s.paper_ids?.slice(0, 3) || [],
        createdAt: s.created_at,
      })) || [],
      raw: slates,
    });
  } catch (error) {
    console.error('[Debug] Error viewing slates:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch slates',
        message: String(error),
      },
      { status: 500 }
    );
  }
}
