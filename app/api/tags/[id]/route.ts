import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// PATCH /api/tags/[id] - Update tag name or color
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { name, color } = await request.json();

    // Check tag exists and belongs to user
    const { data: tag, error: fetchError } = await supabase
      .from('user_work_tags')
      .select('id, is_default')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json({ error: 'Tag not found' }, { status: 404 });
    }

    const updateData: { name?: string; color?: string } = {};

    if (color) updateData.color = color;

    if (name !== undefined) {
      if (tag.is_default) {
        return NextResponse.json({ error: 'Cannot rename default tag' }, { status: 400 });
      }
      if (!name || typeof name !== 'string' || name.trim().length === 0) {
        return NextResponse.json({ error: 'Tag name is required' }, { status: 400 });
      }
      const words = name.trim().split(/\s+/);
      if (words.length > 10) {
        return NextResponse.json({ error: 'Tag name must be 10 words or fewer' }, { status: 400 });
      }
      updateData.name = name.trim();
    }

    const { data: updated, error } = await supabase
      .from('user_work_tags')
      .update(updateData)
      .eq('id', params.id)
      .eq('user_id', user.id)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ tag: updated });
  } catch (error) {
    console.error('Error updating tag:', error);
    return NextResponse.json(
      { error: 'Failed to update tag' },
      { status: 500 }
    );
  }
}

// DELETE /api/tags/[id] - Delete a tag
export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // Check if tag is a default tag
    const { data: tag, error: fetchError } = await supabase
      .from('user_work_tags')
      .select('id, is_default')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json({ error: 'Tag not found' }, { status: 404 });
    }

    if (tag.is_default) {
      return NextResponse.json({ error: 'Cannot delete default tag' }, { status: 400 });
    }

    const { error } = await supabase
      .from('user_work_tags')
      .delete()
      .eq('id', params.id)
      .eq('user_id', user.id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting tag:', error);
    return NextResponse.json(
      { error: 'Failed to delete tag' },
      { status: 500 }
    );
  }
}
