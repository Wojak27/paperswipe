import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { UpdateTagInput } from '@/lib/types/tags';

export const runtime = 'edge';

/**
 * PATCH /api/tags/[id]
 * Update a user's tag (name and/or color)
 * Users can update their custom tags and their copies of default tags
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

    const tagId = params.id;
    const body = await request.json();
    const { name, color } = body as UpdateTagInput;

    // Verify the tag belongs to the user
    const { data: tag, error: fetchError } = await supabase
      .from('user_tags')
      .select('*')
      .eq('id', tagId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json(
        { error: 'Tag not found' },
        { status: 404 }
      );
    }

    // Category tags cannot be renamed (they match arXiv categories)
    if (tag.tag_type === 'category' && name && name !== tag.name) {
      return NextResponse.json(
        { error: 'Category tags cannot be renamed' },
        { status: 400 }
      );
    }

    // Build update object
    const updates: Partial<UpdateTagInput> = {};
    if (name && name.trim()) {
      // Check for duplicate name
      const { data: existing } = await supabase
        .from('user_tags')
        .select('id')
        .eq('user_id', user.id)
        .eq('name', name.trim())
        .neq('id', tagId)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: 'You already have a tag with this name' },
          { status: 409 }
        );
      }

      updates.name = name.trim();
    }

    if (color && /^#[0-9A-F]{6}$/i.test(color)) {
      updates.color = color;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      );
    }

    // Update the tag
    const { data: updatedTag, error: updateError } = await supabase
      .from('user_tags')
      .update(updates)
      .eq('id', tagId)
      .eq('user_id', user.id)
      .select()
      .single();

    if (updateError) {
      console.error('Error updating tag:', updateError);
      return NextResponse.json(
        { error: 'Failed to update tag' },
        { status: 500 }
      );
    }

    return NextResponse.json({ tag: updatedTag });
  } catch (error) {
    console.error('Error in PATCH /api/tags/[id]:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tags/[id]
 * Delete a user's custom tag
 * Users can only delete custom tags (not default or category tags)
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

    const tagId = params.id;

    // Verify the tag belongs to the user and is a custom tag
    const { data: tag, error: fetchError } = await supabase
      .from('user_tags')
      .select('*')
      .eq('id', tagId)
      .eq('user_id', user.id)
      .single();

    if (fetchError || !tag) {
      return NextResponse.json(
        { error: 'Tag not found' },
        { status: 404 }
      );
    }

    // Only custom tags can be deleted
    if (tag.tag_type !== 'custom') {
      return NextResponse.json(
        { error: `Cannot delete ${tag.tag_type} tags. You can only delete custom tags.` },
        { status: 400 }
      );
    }

    // Delete the tag (cascade will remove paper_tags entries)
    const { error: deleteError } = await supabase
      .from('user_tags')
      .delete()
      .eq('id', tagId)
      .eq('user_id', user.id);

    if (deleteError) {
      console.error('Error deleting tag:', deleteError);
      return NextResponse.json(
        { error: 'Failed to delete tag' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in DELETE /api/tags/[id]:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
