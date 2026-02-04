import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET: One-click unsubscribe from email clients (List-Unsubscribe header)
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  return handleUnsubscribe(token);
}

// POST: Unsubscribe from the web page form
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const token = body.token || request.nextUrl.searchParams.get('token');
  return handleUnsubscribe(token, body.reason);
}

async function handleUnsubscribe(token: string | null, reason?: string) {
  // Always return success for privacy (don't leak whether user exists)
  if (!token) {
    return NextResponse.json({ success: true });
  }

  try {
    const supabase = await createServiceClient();

    await supabase
      .from('user_email_preferences')
      .update({
        subscribed_to_newsletters: false,
        subscribed_to_recommendations: false,
        subscribed_to_product_updates: false,
        subscribed_to_research_highlights: false,
        unsubscribed_at: new Date().toISOString(),
        unsubscribe_reason: reason || 'one-click unsubscribe',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', token);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Unsubscribe] Error:', error);
    // Still return success for privacy
    return NextResponse.json({ success: true });
  }
}
