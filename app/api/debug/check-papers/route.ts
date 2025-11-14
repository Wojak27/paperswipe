import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to check what papers exist in database for given categories
 *
 * GET /api/debug/check-papers?cats=cs.AI,cs.LG&days=2
 */
export async function GET(request: Request) {
  const supabase = await createClient();

  const url = new URL(request.url);
  const catsParam = url.searchParams.get('cats');
  const daysParam = url.searchParams.get('days') || '7';

  const categories = catsParam ? catsParam.split(',') : ['cs.AI', 'cs.LG'];
  const days = parseInt(daysParam);

  const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  try {
    // Get papers for each category
    const results: Record<string, any> = {};

    for (const category of categories) {
      const { data: papers, count } = await supabase
        .from('papers')
        .select('id, title, published_at, categories', { count: 'exact' })
        .contains('categories', [category])
        .gte('published_at', cutoffDate)
        .order('published_at', { ascending: false })
        .limit(10);

      results[category] = {
        count: count || 0,
        recentPapers: papers?.map(p => ({
          id: p.id,
          title: p.title.substring(0, 80) + '...',
          published: p.published_at,
          categories: p.categories,
        })) || [],
      };
    }

    // Get total paper count in database
    const { count: totalCount } = await supabase
      .from('papers')
      .select('*', { count: 'exact', head: true });

    // Get papers by date range
    const { count: recentCount } = await supabase
      .from('papers')
      .select('*', { count: 'exact', head: true })
      .gte('published_at', cutoffDate);

    return NextResponse.json({
      cutoffDate,
      daysBack: days,
      requestedCategories: categories,
      totalPapersInDB: totalCount || 0,
      recentPapersInDB: recentCount || 0,
      byCategory: results,
    });
  } catch (error) {
    console.error('[Debug] Error checking papers:', error);
    return NextResponse.json(
      {
        error: 'Failed to check papers',
        message: String(error),
      },
      { status: 500 }
    );
  }
}
