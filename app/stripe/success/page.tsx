import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-02-24.acacia',
});

export default async function StripeSuccessPage({
  searchParams,
}: {
  searchParams: { session_id?: string };
}) {
  const supabase = await createClient();

  // Get authenticated user
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Check if we have a session_id (Stripe redirected with it)
  const sessionId = searchParams.session_id;

  if (!sessionId) {
    // No session ID, redirect to settings
    redirect('/me/settings?success=true');
  }

  // Retrieve the checkout session from Stripe
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  // Verify the session belongs to this user
  if (session.metadata?.supabase_user_id !== user.id) {
    console.error('[Success Page] Session does not belong to user');
    redirect('/me/settings?pending=true');
  }

  if (session.payment_status !== 'paid') {
    console.error('[Success Page] Payment not completed:', session.payment_status);
    redirect('/me/settings?pending=true');
  }

  // Update user profile to Pro tier using service role client (bypasses RLS)
  console.log(`[Success Page] Updating user ${user.id} to Pro tier`);
  console.log(`[Success Page] Subscription ID: ${session.subscription}`);

  const serviceSupabase = await createServiceClient();
  const { data: updateData, error: updateError } = await serviceSupabase
    .from('profiles')
    .update({
      subscription_tier: 'pro',
      stripe_subscription_id: session.subscription as string,
      subscription_status: 'active',
    })
    .eq('user_id', user.id)
    .select();

  if (updateError) {
    console.error('[Success Page] Error updating profile:', updateError);
    console.error('[Success Page] Update error details:', JSON.stringify(updateError, null, 2));
    redirect('/me/settings?pending=true');
  }

  if (!updateData || updateData.length === 0) {
    console.error('[Success Page] No rows updated - profile may not exist');
    redirect('/me/settings?pending=true');
  }

  console.log(`[Success Page] User ${user.id} upgraded to Pro successfully`);
  console.log(`[Success Page] Updated profile:`, JSON.stringify(updateData[0], null, 2));

  // Revalidate the settings page to show updated tier
  revalidatePath('/me/settings');

  redirect('/me/settings?success=true');
}
