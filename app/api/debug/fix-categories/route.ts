import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to fix corrupted category data
 * Removes the XML scheme attribute from categories
 *
 * GET /api/debug/fix-categories?dryRun=true
 */
export async function GET(request: Request) {
  const supabase = await createClient();

  const url = new URL(request.url);
  const dryRun = url.searchParams.get('dryRun') !== 'false';

  try {
    // Get all papers
    const { data: papers, error } = await supabase
      .from('papers')
      .select('id, categories');

    if (error) throw error;

    if (!papers || papers.length === 0) {
      return NextResponse.json({
        message: 'No papers found',
        dryRun,
      });
    }

    const updates: any[] = [];
    let fixedCount = 0;

    for (const paper of papers) {
      const originalCategories = paper.categories;
      const fixedCategories = originalCategories.map((cat: string) => {
        // Remove the XML scheme attribute if present
        // Example: 'cs.AI" scheme="http://arxiv.org/schemas/atom' -> 'cs.AI'
        return cat.split('"')[0].trim();
      });

      // Check if any categories changed
      const hasChanged = fixedCategories.some(
        (cat: string, i: number) => cat !== originalCategories[i]
      );

      if (hasChanged) {
        fixedCount++;
        updates.push({
          id: paper.id,
          before: originalCategories,
          after: fixedCategories,
        });

        if (!dryRun) {
          // Update the paper
          await supabase
            .from('papers')
            .update({ categories: fixedCategories })
            .eq('id', paper.id);
        }
      }
    }

    return NextResponse.json({
      dryRun,
      totalPapers: papers.length,
      papersNeedingFix: fixedCount,
      papersFixed: dryRun ? 0 : fixedCount,
      sampleUpdates: updates.slice(0, 10),
      message: dryRun
        ? 'Dry run complete. Add ?dryRun=false to apply fixes.'
        : 'Categories fixed successfully!',
    });
  } catch (error) {
    console.error('[Debug] Error fixing categories:', error);
    return NextResponse.json(
      {
        error: 'Failed to fix categories',
        message: String(error),
      },
      { status: 500 }
    );
  }
}
