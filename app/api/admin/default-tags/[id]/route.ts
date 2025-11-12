import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { UpdateDefaultTagInput } from '@/lib/types/tags';

export const runtime = 'edge';

/**
 * PATCH /api/admin/default-tags/[id]
 * Update a default tag (admin only)
 * Changes propagate to all users who haven't customized this tag
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const tagId = params.id;
    const body = await request.json();
    const {
      name,
      color,
      description,
      sort_order,
      is_active
    } = body as UpdateDefaultTagInput;

    // Verify tag exists
    const { data: tag, error: fetchError } = await supabase
      .from('default_tags')
      .select('*')
      .eq('id', tagId)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json(
        { error: 'Default tag not found' },
        { status: 404 }
      );
    }

    // Build updates
    const updates: Partial<UpdateDefaultTagInput> = {};

    if (name && name.trim() && name.trim() !== tag.name) {
      // Check for duplicate name
      const { data: existing } = await supabase
        .from('default_tags')
        .select('id')
        .eq('name', name.trim())
        .neq('id', tagId)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: 'A default tag with this name already exists' },
          { status: 409 }
        );
      }

      updates.name = name.trim();
    }

    if (color && /^#[0-9A-F]{6}$/i.test(color)) {
      updates.color = color;
    }

    if (description !== undefined) {
      updates.description = description?.trim() || undefined;
    }

    if (typeof sort_order === 'number') {
      updates.sort_order = sort_order;
    }

    if (typeof is_active === 'boolean') {
      updates.is_active = is_active;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      );
    }

    // Update the default tag
    const { data: updatedTag, error: updateError } = await supabase
      .from('default_tags')
      .update(updates)
      .eq('id', tagId)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating default tag:', updateError);
      return NextResponse.json(
        { error: 'Failed to update default tag' },
        { status: 500 }
      );
    }

    // If name or color changed, update all user_tags that reference this default
    // (only for users who haven't customized the tag)
    if (updates.name || updates.color) {
      const userTagUpdates: { name?: string; color?: string } = {};
      if (updates.name) userTagUpdates.name = updates.name;
      if (updates.color) userTagUpdates.color = updates.color;

      await supabase
        .from('user_tags')
        .update(userTagUpdates)
        .eq('default_tag_id', tagId)
        .eq('tag_type', 'default');
    }

    return NextResponse.json({ tag: updatedTag });
  } catch (error) {
    console.error('Error in PATCH /api/admin/default-tags/[id]:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/default-tags/[id]
 * Deactivate a default tag (admin only)
 * Sets is_active = false instead of actual deletion
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check if user is admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const tagId = params.id;

    // Verify tag exists
    const { data: tag, error: fetchError } = await supabase
      .from('default_tags')
      .select('id')
      .eq('id', tagId)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json(
        { error: 'Default tag not found' },
        { status: 404 }
      );
    }

    // Deactivate instead of delete (soft delete)
    const { error: updateError } = await supabase
      .from('default_tags')
      .update({ is_active: false })
      .eq('id', tagId);

    if (updateError) {
      console.error('Error deactivating default tag:', updateError);
      return NextResponse.json(
        { error: 'Failed to deactivate default tag' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in DELETE /api/admin/default-tags/[id]:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
