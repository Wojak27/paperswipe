import { createClient } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

export async function GET() {
  const supabase = await createClient();

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: decks, error } = await supabase
    .from('decks')
    .select('*')
    .eq('user_id', user.id)
    .order('position', { ascending: true });

  if (error) {
    console.error('Error fetching decks:', error);
    return NextResponse.json({ error: 'Failed to fetch decks' }, { status: 500 });
  }

  return NextResponse.json({ decks });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Check user's subscription tier
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('user_id', user.id)
    .single();

  const tier = profile?.subscription_tier || 'free';

  // Check current deck count
  const { count } = await supabase
    .from('decks')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id);

  // Enforce deck limit: free users can have max 2 decks, pro users unlimited
  const MAX_FREE_DECKS = 2;
  if (tier === 'free' && (count || 0) >= MAX_FREE_DECKS) {
    return NextResponse.json(
      { error: 'Free users can have a maximum of 2 decks. Upgrade to Pro for unlimited decks.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const { name, queries, position, feed_mode } = body;

  if (!name) {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  }

  const insertData: any = {
    user_id: user.id,
    name,
    queries: queries || [],
    position: position || 0,
  };
  if (feed_mode) insertData.feed_mode = feed_mode;

  const { data: deck, error } = await supabase
    .from('decks')
    .insert(insertData)
    .select()
    .single();

  if (error) {
    console.error('Error creating deck:', error);
    return NextResponse.json({ error: 'Failed to create deck' }, { status: 500 });
  }

  return NextResponse.json({ deck });
}
