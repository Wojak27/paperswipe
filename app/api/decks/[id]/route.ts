import { createClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: deck, error } = await supabase
    .from('decks')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single();

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch deck' }, { status: 500 });
  }

  return NextResponse.json({ deck });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { name, queries, position, current_index, feed_mode, snapshot_ids, snapshot_page, snapshot_exhausted } = body;

  const updateData: any = {};
  if (name !== undefined) updateData.name = name;
  if (queries !== undefined) updateData.queries = queries;
  if (position !== undefined) updateData.position = position;
  if (current_index !== undefined) updateData.current_index = current_index;
  if (feed_mode !== undefined) updateData.feed_mode = feed_mode;
  if (snapshot_ids !== undefined) updateData.snapshot_ids = snapshot_ids;
  if (snapshot_page !== undefined) updateData.snapshot_page = snapshot_page;
  if (snapshot_exhausted !== undefined) updateData.snapshot_exhausted = snapshot_exhausted;

  const { data: deck, error } = await supabase
    .from('decks')
    .update(updateData)
    .eq('id', id)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error) {
    console.error('Error updating deck:', error);
    return NextResponse.json({ error: 'Failed to update deck' }, { status: 500 });
  }

  return NextResponse.json({ deck });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { id } = await params;

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { error } = await supabase
    .from('decks')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    console.error('Error deleting deck:', error);
    return NextResponse.json({ error: 'Failed to delete deck' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
