import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2025-02-24.acacia',
});

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';

// Disable body parsing for webhook signature verification
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      return NextResponse.json(
        { error: 'No signature found' },
        { status: 400 }
      );
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return NextResponse.json(
        { error: 'Webhook signature verification failed' },
        { status: 400 }
      );
    }

    // Use service role client to bypass RLS for webhook updates
    const supabase = await createServiceClient();

    // Handle the event
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.supabase_user_id;
        const purchaseType = session.metadata?.purchase_type;

        console.log(`[Webhook] checkout.session.completed for user ${userId}`);
        console.log(`[Webhook] Mode: ${session.mode}`);
        console.log(`[Webhook] Purchase type: ${purchaseType}`);
        console.log(`[Webhook] Payment status: ${session.payment_status}`);

        if (userId && session.payment_status === 'paid') {
          // Determine the tier based on purchase type
          const isLifetime = purchaseType === 'lifetime' || purchaseType === 'alpha_lifetime' || session.mode === 'payment';
          const tier = isLifetime ? 'lifetime' : 'pro';

          // Update user profile
          const { data: updateData, error: updateError } = await supabase
            .from('profiles')
            .update({
              subscription_tier: tier,
              // For one-time payments, we don't have a subscription ID
              stripe_subscription_id: session.subscription as string || null,
              subscription_status: 'active',
            })
            .eq('user_id', userId)
            .select();

          if (updateError) {
            console.error(`[Webhook] Error updating profile:`, updateError);
            console.error(`[Webhook] Update error details:`, JSON.stringify(updateError, null, 2));
          } else if (!updateData || updateData.length === 0) {
            console.error(`[Webhook] No rows updated - profile may not exist for user ${userId}`);
          } else {
            console.log(`[Webhook] User ${userId} upgraded to ${tier} successfully`);
            console.log(`[Webhook] Updated profile:`, JSON.stringify(updateData[0], null, 2));
          }
        } else if (!userId) {
          console.error(`[Webhook] No user_id in session metadata`);
        } else {
          console.error(`[Webhook] Payment not completed: ${session.payment_status}`);
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = subscription.customer as string;

        console.log(`[Webhook] customer.subscription.updated for customer ${customerId}`);
        console.log(`[Webhook] Subscription status: ${subscription.status}`);

        // Find user by Stripe customer ID
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('user_id')
          .eq('stripe_customer_id', customerId)
          .single();

        if (profileError) {
          console.error(`[Webhook] Error finding profile by customer ID ${customerId}:`, profileError);
        } else if (profile) {
          const status = subscription.status;
          const tier = status === 'active' ? 'pro' : 'free';

          const { data: updateData, error: updateError } = await supabase
            .from('profiles')
            .update({
              subscription_tier: tier,
              subscription_status: status,
            })
            .eq('user_id', profile.user_id)
            .select();

          if (updateError) {
            console.error(`[Webhook] Error updating subscription status:`, updateError);
          } else {
            console.log(`[Webhook] Subscription updated for user ${profile.user_id}: ${status}`);
            console.log(`[Webhook] Updated profile:`, JSON.stringify(updateData?.[0], null, 2));
          }
        } else {
          console.error(`[Webhook] No profile found for customer ${customerId}`);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = subscription.customer as string;

        // Find user by Stripe customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('user_id')
          .eq('stripe_customer_id', customerId)
          .single();

        if (profile) {
          await supabase
            .from('profiles')
            .update({
              subscription_tier: 'free',
              subscription_status: 'canceled',
            })
            .eq('user_id', profile.user_id);

          console.log(`[Stripe] Subscription canceled for user ${profile.user_id}`);
        }
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer as string;

        // Find user by Stripe customer ID
        const { data: profile } = await supabase
          .from('profiles')
          .select('user_id')
          .eq('stripe_customer_id', customerId)
          .single();

        if (profile) {
          await supabase
            .from('profiles')
            .update({
              subscription_status: 'past_due',
            })
            .eq('user_id', profile.user_id);

          console.log(`[Stripe] Payment failed for user ${profile.user_id}`);
        }
        break;
      }

      default:
        console.log(`[Stripe] Unhandled event type: ${event.type}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Error processing webhook:', error);
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
