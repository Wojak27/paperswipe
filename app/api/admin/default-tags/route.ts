import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { CreateDefaultTagInput } from '@/lib/types/tags';

export const runtime = 'edge';

/**
 * GET /api/admin/default-tags
 * List all default tags (admin only)
 */
export async function GET() {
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

    // Fetch all default tags (including inactive)
    const { data: tags, error } = await supabase
      .from('default_tags')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Error fetching default tags:', error);
      return NextResponse.json(
        { error: 'Failed to fetch default tags' },
        { status: 500 }
      );
    }

    return NextResponse.json({ tags: tags || [] });
  } catch (error) {
    console.error('Error in GET /api/admin/default-tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/default-tags
 * Create a new default tag (admin only)
 */
export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const {
      name,
      color,
      description,
      sort_order = 0,
      tag_type = 'label'
    } = body as CreateDefaultTagInput;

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

    // Check for duplicate name
    const { data: existing } = await supabase
      .from('default_tags')
      .select('id')
      .eq('name', name.trim())
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: 'A default tag with this name already exists' },
        { status: 409 }
      );
    }

    // Create the default tag
    const { data: tag, error } = await supabase
      .from('default_tags')
      .insert({
        name: name.trim(),
        color,
        description: description?.trim() || null,
        sort_order,
        tag_type,
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating default tag:', error);
      return NextResponse.json(
        { error: 'Failed to create default tag' },
        { status: 500 }
      );
    }

    return NextResponse.json({ tag }, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/admin/default-tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
