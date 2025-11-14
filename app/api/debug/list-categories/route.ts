import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to list all unique categories in the papers table
 */
export async function GET() {
  const supabase = await createClient();

  try {
    // Get sample of recent papers to see their categories
    const { data: papers } = await supabase
      .from('papers')
      .select('id, title, categories, published_at')
      .order('published_at', { ascending: false })
      .limit(50);

    // Extract all unique categories
    const categoriesSet = new Set<string>();
    const categoryCount: Record<string, number> = {};

    papers?.forEach(paper => {
      paper.categories.forEach((cat: string) => {
        categoriesSet.add(cat);
        categoryCount[cat] = (categoryCount[cat] || 0) + 1;
      });
    });

    // Sort by frequency
    const sortedCategories = Object.entries(categoryCount)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, count]) => ({ category: cat, count }));

    return NextResponse.json({
      totalPapersChecked: papers?.length || 0,
      uniqueCategories: Array.from(categoriesSet).sort(),
      categoriesByFrequency: sortedCategories,
      samplePapers: papers?.slice(0, 5).map(p => ({
        id: p.id,
        title: p.title.substring(0, 60) + '...',
        categories: p.categories,
        published: p.published_at,
      })),
    });
  } catch (error) {
    console.error('[Debug] Error listing categories:', error);
    return NextResponse.json(
      {
        error: 'Failed to list categories',
        message: String(error),
      },
      { status: 500 }
    );
  }
}
