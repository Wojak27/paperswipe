import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// POST /api/tags/papers - Assign a tag to a paper
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { tagId, workId } = await request.json();

    if (!tagId || !workId) {
      return NextResponse.json({ error: 'tagId and workId are required' }, { status: 400 });
    }

    const { error } = await supabase
      .from('work_tags')
      .upsert({
        user_id: user.id,
        work_id: workId,
        tag_id: tagId,
      }, { onConflict: 'user_id,work_id,tag_id' });

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error assigning tag:', error);
    return NextResponse.json(
      { error: 'Failed to assign tag' },
      { status: 500 }
    );
  }
}

// DELETE /api/tags/papers - Remove a tag from a paper
export async function DELETE(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { tagId, workId } = await request.json();

    if (!tagId || !workId) {
      return NextResponse.json({ error: 'tagId and workId are required' }, { status: 400 });
    }

    const { error } = await supabase
      .from('work_tags')
      .delete()
      .eq('user_id', user.id)
      .eq('work_id', workId)
      .eq('tag_id', tagId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing tag:', error);
    return NextResponse.json(
      { error: 'Failed to remove tag' },
      { status: 500 }
    );
  }
}
