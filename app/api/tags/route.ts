import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET /api/tags - List user's tags ordered by priority
export async function GET() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { data: initialTags, error } = await supabase
      .from('user_work_tags')
      .select('*')
      .eq('user_id', user.id)
      .order('priority', { ascending: true });
    
    let tags = initialTags;

    if (error) throw error;

    // Auto-create default "Important" tag if user has no tags
    if (!tags || tags.length === 0) {
      const { error: insertError } = await supabase
        .from('user_work_tags')
        .upsert({
          user_id: user.id,
          name: 'Important',
          color: '#ef4444',
          priority: 0,
          is_default: true,
        }, { onConflict: 'user_id,name' });

      if (insertError) throw insertError;

      const { data: refetched, error: refetchError } = await supabase
        .from('user_work_tags')
        .select('*')
        .eq('user_id', user.id)
        .order('priority', { ascending: true });

      if (refetchError) throw refetchError;
      tags = refetched;
    }

    return NextResponse.json({ tags });
  } catch (error) {
    console.error('Error fetching tags:', error);
    return NextResponse.json(
      { error: 'Failed to fetch tags' },
      { status: 500 }
    );
  }
}

// POST /api/tags - Create a new tag
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { name, color } = await request.json();

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json({ error: 'Tag name is required' }, { status: 400 });
    }

    const words = name.trim().split(/\s+/);
    if (words.length > 10) {
      return NextResponse.json({ error: 'Tag name must be 10 words or fewer' }, { status: 400 });
    }

    // Get next priority value
    const { data: maxRow } = await supabase
      .from('user_work_tags')
      .select('priority')
      .eq('user_id', user.id)
      .order('priority', { ascending: false })
      .limit(1);

    const nextPriority = (maxRow?.[0]?.priority ?? -1) + 1;

    const { data: tag, error } = await supabase
      .from('user_work_tags')
      .insert({
        user_id: user.id,
        name: name.trim(),
        color: color || '#6366f1',
        priority: nextPriority,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'A tag with this name already exists' }, { status: 409 });
      }
      throw error;
    }

    // Silently rejected by trigger if over 100 tags
    if (!tag) {
      return NextResponse.json({ error: 'Could not create tag' }, { status: 400 });
    }

    return NextResponse.json({ tag }, { status: 201 });
  } catch (error) {
    console.error('Error creating tag:', error);
    return NextResponse.json(
      { error: 'Failed to create tag' },
      { status: 500 }
    );
  }
}
