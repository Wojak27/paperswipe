import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

/**
 * GET /api/leaderboard
 * Returns top papers/authors by various metrics with time-period and category filtering
 *
 * Query params:
 * - view: 'papers' | 'authors' | 'rising' | 'activity' (default: 'papers')
 * - period: 'week' | 'month' | 'all' (default: 'all')
 * - field: field_id for category filtering (optional)
 * - metric: 'positive' | 'hot' | 'bookmark' | 'save_rate' | 'popularity' (default: 'positive')
 * - limit: number (default: 50)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const view = searchParams.get('view') || 'papers';
  const period = searchParams.get('period') || 'all';
  const field = searchParams.get('field');
  const metric = searchParams.get('metric') || 'positive';
  const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100);

  try {
    const supabase = await createClient();

    // Get available fields for filtering
    const { data: fields } = await supabase
      .from('fields')
      .select('id, display_name, domain_id')
      .order('display_name');

    const fieldsArray = fields || [];

    // Handle different views
    switch (view) {
      case 'authors':
        return handleAuthorsView(supabase, period, limit, fieldsArray);
      case 'rising':
        return handleRisingView(supabase, field, limit, fieldsArray);
      case 'activity':
        return handleActivityView(supabase, period, field, fieldsArray);
      case 'papers':
      default:
        return handlePapersView(supabase, period, field, metric, limit, fieldsArray);
    }
  } catch (error) {
    console.error('Error in leaderboard API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Papers leaderboard view
 */
async function handlePapersView(
  supabase: any,
  period: string,
  field: string | null,
  metric: string,
  limit: number,
  fields: any[]
) {
  // Build the query based on period
  let orderColumn: string;
  const selectColumns = `
    work_id,
    hot_count,
    bookmark_count,
    skip_count,
    popularity_score,
    last_hot_at,
    weekly_hot_count,
    weekly_bookmark_count,
    monthly_hot_count,
    monthly_bookmark_count,
    primary_field_id,
    works!inner(
      id,
      title,
      publication_date,
      pdf_url,
      openalex_data
    )
  `;

  // Determine order column based on period and metric
  if (metric === 'save_rate') {
    // Save rate: hot / (hot + skip), min 10 interactions
    orderColumn = 'hot_count'; // Will filter and sort in-memory
  } else if (metric === 'popularity') {
    orderColumn = 'popularity_score';
  } else if (metric === 'hot') {
    orderColumn = period === 'week' ? 'weekly_hot_count' : period === 'month' ? 'monthly_hot_count' : 'hot_count';
  } else if (metric === 'bookmark') {
    orderColumn = period === 'week' ? 'weekly_bookmark_count' : period === 'month' ? 'monthly_bookmark_count' : 'bookmark_count';
  } else {
    // Default: positive (hot + bookmark)
    if (period === 'week') {
      orderColumn = 'weekly_hot_count'; // Will combine in query
    } else if (period === 'month') {
      orderColumn = 'monthly_hot_count';
    } else {
      orderColumn = 'hot_count';
    }
  }

  let query = supabase
    .from('work_stats')
    .select(selectColumns);

  // Apply field filter
  if (field) {
    query = query.eq('primary_field_id', field);
  }

  // Order by appropriate column
  query = query.order(orderColumn, { ascending: false });

  // For positive metric with time period, we need more results to re-sort
  const fetchLimit = metric === 'positive' || metric === 'save_rate' ? limit * 2 : limit;
  query = query.limit(fetchLimit);

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching leaderboard:', error);
    return NextResponse.json(
      { error: 'Failed to fetch leaderboard data' },
      { status: 500 }
    );
  }

  // Transform and possibly re-sort data
  let leaderboard = data?.map((item: any) => {
    const positiveCount = period === 'week'
      ? (item.weekly_hot_count || 0) + (item.weekly_bookmark_count || 0)
      : period === 'month'
        ? (item.monthly_hot_count || 0) + (item.monthly_bookmark_count || 0)
        : (item.hot_count || 0) + (item.bookmark_count || 0);

    const totalInteractions = (item.hot_count || 0) + (item.skip_count || 0);
    const saveRate = totalInteractions >= 10 ? item.hot_count / totalInteractions : null;

    // Extract authors from openalex_data
    const authors = item.works?.openalex_data?.authorships?.map(
      (a: any) => a.author?.display_name
    ).filter(Boolean).slice(0, 5) || [];

    // Get field name
    const fieldInfo = fields?.find((f: any) => f.id === item.primary_field_id);

    return {
      work_id: item.work_id,
      title: item.works?.title,
      authors,
      publication_date: item.works?.publication_date,
      pdf_url: item.works?.pdf_url,
      hot_count: item.hot_count,
      bookmark_count: item.bookmark_count,
      skip_count: item.skip_count,
      positive_count: positiveCount,
      popularity_score: item.popularity_score,
      save_rate: saveRate,
      last_hot_at: item.last_hot_at,
      field: fieldInfo ? { id: fieldInfo.id, display_name: fieldInfo.display_name } : null,
    };
  }) || [];

  // Re-sort for positive metric
  if (metric === 'positive') {
    leaderboard.sort((a: any, b: any) => b.positive_count - a.positive_count);
  } else if (metric === 'save_rate') {
    leaderboard = leaderboard
      .filter((p: any) => p.save_rate !== null)
      .sort((a: any, b: any) => (b.save_rate || 0) - (a.save_rate || 0));
  }

  // Trim to limit
  leaderboard = leaderboard.slice(0, limit);

  // Get overall stats
  const stats = await getGlobalStats(supabase, period, field);

  return NextResponse.json({
    view: 'papers',
    period,
    leaderboard,
    stats,
    fields: fields || [],
  });
}

/**
 * Authors leaderboard view
 */
async function handleAuthorsView(
  supabase: any,
  period: string,
  limit: number,
  fields: any[]
) {
  const orderColumn = period === 'week' ? 'weekly_saves' : period === 'month' ? 'monthly_saves' : 'total_saves';

  const { data, error } = await supabase
    .from('author_leaderboard_stats')
    .select('*')
    .order(orderColumn, { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching author leaderboard:', error);
    return NextResponse.json(
      { error: 'Failed to fetch author leaderboard' },
      { status: 500 }
    );
  }

  const authors = data?.map((item: any) => ({
    author_id: item.author_id,
    display_name: item.display_name,
    total_saves: item.total_saves,
    total_papers_saved: item.total_papers_saved,
    weekly_saves: item.weekly_saves,
    monthly_saves: item.monthly_saves,
    saves_for_period: period === 'week' ? item.weekly_saves : period === 'month' ? item.monthly_saves : item.total_saves,
  })) || [];

  const stats = await getGlobalStats(supabase, period, null);

  return NextResponse.json({
    view: 'authors',
    period,
    authors,
    stats,
    fields: fields || [],
  });
}

/**
 * Rising papers view - papers with highest week-over-week growth
 */
async function handleRisingView(
  supabase: any,
  field: string | null,
  limit: number,
  fields: any[]
) {
  let query = supabase
    .from('work_stats')
    .select(`
      work_id,
      hot_count,
      bookmark_count,
      weekly_hot_count,
      weekly_bookmark_count,
      prev_week_positive_count,
      primary_field_id,
      works!inner(
        id,
        title,
        publication_date,
        pdf_url,
        openalex_data
      )
    `)
    .gte('weekly_hot_count', 3) // Minimum 3 hot this week
    .order('weekly_hot_count', { ascending: false })
    .limit(200); // Fetch more to filter

  if (field) {
    query = query.eq('primary_field_id', field);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching rising papers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch rising papers' },
      { status: 500 }
    );
  }

  // Calculate growth rate and filter
  const rising = data?.map((item: any) => {
    const thisWeek = (item.weekly_hot_count || 0) + (item.weekly_bookmark_count || 0);
    const prevWeek = item.prev_week_positive_count || 0;
    const growthRate = prevWeek > 0 ? (thisWeek - prevWeek) / prevWeek : thisWeek > 0 ? 1 : 0;

    const authors = item.works?.openalex_data?.authorships?.map(
      (a: any) => a.author?.display_name
    ).filter(Boolean).slice(0, 5) || [];

    const fieldInfo = fields?.find((f: any) => f.id === item.primary_field_id);

    return {
      work_id: item.work_id,
      title: item.works?.title,
      authors,
      publication_date: item.works?.publication_date,
      pdf_url: item.works?.pdf_url,
      hot_count: item.hot_count,
      bookmark_count: item.bookmark_count,
      this_week_count: thisWeek,
      prev_week_count: prevWeek,
      growth_rate: growthRate,
      field: fieldInfo ? { id: fieldInfo.id, display_name: fieldInfo.display_name } : null,
    };
  })
    .filter((p: any) => p.growth_rate >= 0.5 || (p.prev_week_count === 0 && p.this_week_count >= 5)) // 50%+ growth or new with 5+ saves
    .sort((a: any, b: any) => b.growth_rate - a.growth_rate)
    .slice(0, limit) || [];

  const stats = await getGlobalStats(supabase, 'week', field);

  return NextResponse.json({
    view: 'rising',
    rising,
    stats,
    fields: fields || [],
  });
}

/**
 * Activity stats view
 */
async function handleActivityView(
  supabase: any,
  period: string,
  field: string | null,
  fields: any[]
) {
  const stats = await getGlobalStats(supabase, period, field);

  return NextResponse.json({
    view: 'activity',
    period,
    stats,
    fields: fields || [],
  });
}

/**
 * Get global stats for the given period and optional field filter
 */
async function getGlobalStats(supabase: any, period: string, field: string | null) {
  let query = supabase.from('work_stats').select('*');

  if (field) {
    query = query.eq('primary_field_id', field);
  }

  const { data: statsData } = await query;

  if (!statsData || statsData.length === 0) {
    return {
      totalPapers: 0,
      totalSaves: 0,
      totalBookmarks: 0,
      totalSkips: 0,
      totalInteractions: 0,
    };
  }

  if (period === 'week') {
    const totalHots = statsData.reduce((sum: number, s: any) => sum + (s.weekly_hot_count || 0), 0);
    const totalBookmarks = statsData.reduce((sum: number, s: any) => sum + (s.weekly_bookmark_count || 0), 0);
    const totalSkips = statsData.reduce((sum: number, s: any) => sum + (s.weekly_skip_count || 0), 0);

    return {
      totalPapers: statsData.length,
      totalSaves: totalHots,
      totalBookmarks,
      totalSkips,
      totalInteractions: totalHots + totalBookmarks + totalSkips,
    };
  } else if (period === 'month') {
    const totalHots = statsData.reduce((sum: number, s: any) => sum + (s.monthly_hot_count || 0), 0);
    const totalBookmarks = statsData.reduce((sum: number, s: any) => sum + (s.monthly_bookmark_count || 0), 0);
    const totalSkips = statsData.reduce((sum: number, s: any) => sum + (s.monthly_skip_count || 0), 0);

    return {
      totalPapers: statsData.length,
      totalSaves: totalHots,
      totalBookmarks,
      totalSkips,
      totalInteractions: totalHots + totalBookmarks + totalSkips,
    };
  } else {
    const totalHots = statsData.reduce((sum: number, s: any) => sum + (s.hot_count || 0), 0);
    const totalBookmarks = statsData.reduce((sum: number, s: any) => sum + (s.bookmark_count || 0), 0);
    const totalSkips = statsData.reduce((sum: number, s: any) => sum + (s.skip_count || 0), 0);

    return {
      totalPapers: statsData.length,
      totalSaves: totalHots,
      totalBookmarks,
      totalSkips,
      totalInteractions: totalHots + totalBookmarks + totalSkips,
    };
  }
}
