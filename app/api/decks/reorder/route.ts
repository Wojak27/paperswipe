import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

interface ReorderItem {
  id: string;
  position: number;
}

/**
 * POST /api/decks/reorder
 *
 * Batch updates deck positions for reordering.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { deckIds } = body as { deckIds: ReorderItem[] };

    if (!Array.isArray(deckIds) || deckIds.length === 0) {
      return NextResponse.json({ error: 'Invalid deckIds array' }, { status: 400 });
    }

    // Update each deck's position
    const updates = deckIds.map(({ id, position }) =>
      supabase
        .from('decks')
        .update({ position })
        .eq('id', id)
        .eq('user_id', user.id)
    );

    await Promise.all(updates);

    console.log(`[Reorder] Updated ${deckIds.length} deck positions for user ${user.id}`);

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('[Reorder] Error:', error);
    return NextResponse.json({ error: 'Failed to reorder decks' }, { status: 500 });
  }
}
