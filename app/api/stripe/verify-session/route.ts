import { NextRequest, NextResponse } from 'next/server';
import { createClient, getAdminClient } from '@/lib/supabase/server';
import Stripe from 'stripe';

export const runtime = 'nodejs'; // Stripe requires Node.js runtime

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2025-02-24.acacia',
});

/**
 * Verify and process a completed Stripe checkout session
 * This endpoint can be called after checkout to manually verify and update the subscription
 */
export async function POST(request: NextRequest) {
  try {
    const { sessionId } = await request.json();

    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID is required' },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Verify user is authenticated
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Retrieve the checkout session from Stripe
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    // Verify the session belongs to this user
    if (session.metadata?.supabase_user_id !== user.id) {
      return NextResponse.json(
        { error: 'Session does not belong to this user' },
        { status: 403 }
      );
    }

    // Check if payment was successful
    if (session.payment_status !== 'paid') {
      return NextResponse.json(
        { error: 'Payment not completed', status: session.payment_status },
        { status: 400 }
      );
    }

    // Update user profile to Pro tier. Subscription fields are not writable by
    // the account owner (see migration 101), so this uses the service role; the
    // payment and its owner were verified against Stripe above.
    const { error: updateError } = await getAdminClient()
      .from('profiles')
      .update({
        subscription_tier: 'pro',
        stripe_subscription_id: session.subscription as string,
        subscription_status: 'active',
      })
      .eq('user_id', user.id);

    if (updateError) {
      console.error('[Verify Session] Error updating profile:', updateError);
      return NextResponse.json(
        { error: 'Failed to update subscription' },
        { status: 500 }
      );
    }

    console.log(`[Verify Session] User ${user.id} upgraded to Pro`);

    return NextResponse.json({
      success: true,
      subscription_tier: 'pro',
      subscription_status: 'active',
    });
  } catch (error) {
    console.error('[Verify Session] Error:', error);
    return NextResponse.json(
      { error: 'Failed to verify session' },
      { status: 500 }
    );
  }
}
