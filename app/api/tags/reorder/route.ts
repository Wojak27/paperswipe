import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// PATCH /api/tags/reorder - Batch update tag priorities
export async function PATCH(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { tags } = await request.json();

    if (!Array.isArray(tags)) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    await Promise.all(
      tags.map(({ id, priority }: { id: string; priority: number }) =>
        supabase
          .from('user_work_tags')
          .update({ priority })
          .eq('id', id)
          .eq('user_id', user.id)
      )
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error reordering tags:', error);
    return NextResponse.json(
      { error: 'Failed to reorder tags' },
      { status: 500 }
    );
  }
}
