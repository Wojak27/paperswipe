import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

/**
 * GET /api/leaderboard
 * Returns top papers by various metrics
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const metric = searchParams.get('metric') || 'popularity'; // popularity, hot, bookmark, recent
  const limit = parseInt(searchParams.get('limit') || '50');
  const category = searchParams.get('category'); // Optional filter by category

  try {
    const supabase = await createClient();

    // Build the query
    let query = supabase
      .from('paper_stats')
      .select(`
        paper_id,
        hot_count,
        bookmark_count,
        skip_count,
        popularity_score,
        last_hot_at,
        papers!inner(
          id,
          title,
          authors,
          abstract,
          categories,
          published_at,
          abs_url,
          pdf_url
        )
      `);

    // Apply sorting based on metric
    switch (metric) {
      case 'hot':
        query = query.order('hot_count', { ascending: false });
        break;
      case 'bookmark':
        query = query.order('bookmark_count', { ascending: false });
        break;
      case 'recent':
        query = query.order('last_hot_at', { ascending: false, nullsFirst: false });
        break;
      case 'popularity':
      default:
        query = query.order('popularity_score', { ascending: false });
        break;
    }

    // Apply limit
    query = query.limit(limit);

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching leaderboard:', error);
      return NextResponse.json(
        { error: 'Failed to fetch leaderboard data' },
        { status: 500 }
      );
    }

    // Transform data to flatten structure
    const leaderboard = data?.map((item: any) => ({
      paper_id: item.paper_id,
      hot_count: item.hot_count,
      bookmark_count: item.bookmark_count,
      skip_count: item.skip_count,
      popularity_score: item.popularity_score,
      last_hot_at: item.last_hot_at,
      paper: item.papers,
    })) || [];

    // Filter by category if specified
    const filtered = category
      ? leaderboard.filter((item: any) =>
          item.paper?.categories?.some((cat: string) =>
            cat.toLowerCase().includes(category.toLowerCase())
          )
        )
      : leaderboard;

    // Get overall stats
    const { data: statsData } = await supabase
      .from('paper_stats')
      .select('hot_count, bookmark_count, skip_count');

    const totalHots = statsData?.reduce((sum, s) => sum + (s.hot_count || 0), 0) || 0;
    const totalBookmarks = statsData?.reduce((sum, s) => sum + (s.bookmark_count || 0), 0) || 0;
    const totalSkips = statsData?.reduce((sum, s) => sum + (s.skip_count || 0), 0) || 0;

    return NextResponse.json({
      leaderboard: filtered,
      stats: {
        totalPapers: statsData?.length || 0,
        totalHots,
        totalBookmarks,
        totalSkips,
        totalInteractions: totalHots + totalBookmarks + totalSkips,
      },
    });
  } catch (error) {
    console.error('Error in leaderboard API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
