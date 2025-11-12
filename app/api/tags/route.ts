import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CreateTagInput } from '@/lib/types/tags';

export const runtime = 'edge';

/**
 * GET /api/tags
 * Fetch all tags for the current user (custom, default copies, and categories)
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Initialize default tags for user if they don't have any yet
    const { data: existingTags } = await supabase
      .from('user_tags')
      .select('id')
      .eq('user_id', user.id)
      .eq('tag_type', 'default')
      .limit(1);

    // If user has no default tags, initialize them
    if (!existingTags || existingTags.length === 0) {
      await supabase.rpc('initialize_user_default_tags', {
        p_user_id: user.id
      });
    }

    // Fetch all user's tags grouped by type
    const { data: tags, error } = await supabase
      .from('user_tags')
      .select('*')
      .eq('user_id', user.id)
      .order('tag_type', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching tags:', error);
      return NextResponse.json(
        { error: 'Failed to fetch tags' },
        { status: 500 }
      );
    }

    // Group tags by type for easier frontend consumption
    const grouped = {
      default: tags?.filter(t => t.tag_type === 'default') || [],
      custom: tags?.filter(t => t.tag_type === 'custom') || [],
      category: tags?.filter(t => t.tag_type === 'category') || [],
    };

    return NextResponse.json({
      tags: tags || [],
      grouped,
    });
  } catch (error) {
    console.error('Error in GET /api/tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tags
 * Create a new custom tag for the current user
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { name, color, tag_type = 'custom' } = body as CreateTagInput;

    // Validation
    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Tag name is required' },
        { status: 400 }
      );
    }

    if (!color || !/^#[0-9A-F]{6}$/i.test(color)) {
      return NextResponse.json(
        { error: 'Valid hex color is required (e.g., #3B82F6)' },
        { status: 400 }
      );
    }

    // Check if user already has a tag with this name
    const { data: existing } = await supabase
      .from('user_tags')
      .select('id')
      .eq('user_id', user.id)
      .eq('name', name.trim())
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'You already have a tag with this name' },
        { status: 409 }
      );
    }

    // Create the tag
    const { data: tag, error } = await supabase
      .from('user_tags')
      .insert({
        user_id: user.id,
        name: name.trim(),
        color,
        tag_type,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating tag:', error);
      return NextResponse.json(
        { error: 'Failed to create tag' },
        { status: 500 }
      );
    }

    return NextResponse.json({ tag }, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
