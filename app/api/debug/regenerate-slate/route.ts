/**
 * Debug endpoint to regenerate today's slate
 * DELETE /api/debug/regenerate-slate
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const today = new Date().toISOString().split('T')[0];

    // Delete today's slates
    const { error: deleteError } = await supabase
      .from('user_slates')
      .delete()
      .eq('user_id', user.id)
      .eq('date', today);

    if (deleteError) {
      console.error('[Debug] Error deleting slates:', deleteError);
    }

    // Get user's interactions to exclude from slate
    const { data: interactions } = await supabase
      .from('interactions')
      .select('paper_id')
      .eq('user_id', user.id)
      .in('action', ['hot', 'bookmark', 'skip']);

    const excludedPaperIds = new Set(
      (interactions || []).map((i: any) => i.paper_id)
    );

    // Regenerate slates with alert papers
    await generateAndStoreSlates(user.id, today, supabase, excludedPaperIds);

    // Fetch the new slates to show what was generated
    const { data: newSlates } = await supabase
      .from('user_slates')
      .select('mode, paper_ids')
      .eq('user_id', user.id)
      .eq('date', today);

    return NextResponse.json({
      message: 'Slates regenerated successfully',
      slates: (newSlates || []).map((s: any) => ({
        mode: s.mode,
        paperCount: s.paper_ids?.length || 0,
      })),
    });

  } catch (error) {
    console.error('[Debug] Error regenerating slate:', error);
    return NextResponse.json(
      {
        error: 'Failed to regenerate slate',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
