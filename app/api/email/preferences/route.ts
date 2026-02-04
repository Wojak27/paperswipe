import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('user_email_preferences')
    .select('*')
    .eq('user_id', user.id)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();

  // Only allow updating known preference fields
  const allowedFields = [
    'subscribed_to_newsletters',
    'subscribed_to_recommendations',
    'subscribed_to_product_updates',
    'subscribed_to_research_highlights',
    'email_frequency',
  ];

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const field of allowedFields) {
    if (field in body) {
      updates[field] = body[field];
    }
  }

  // If re-subscribing, clear unsubscribe fields
  const isResubscribing = allowedFields
    .filter(f => f.startsWith('subscribed_to_'))
    .some(f => body[f] === true);

  if (isResubscribing) {
    updates.unsubscribed_at = null;
    updates.unsubscribe_reason = null;
  }

  const { data, error } = await supabase
    .from('user_email_preferences')
    .update(updates)
    .eq('user_id', user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data);
}
