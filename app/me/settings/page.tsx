import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import PromoCodeInput from '@/components/PromoCodeInput';
import TagManagementSection from '@/components/TagManagementSection';
import AlertManagementSection from '@/components/AlertManagementSection';
import UpgradeToProSection from '@/components/UpgradeToProSection';
import StripeStatusBanner from '@/components/StripeStatusBanner';
import { Crown } from 'lucide-react';

interface RedeemedCode {
  code: string;
  redeemed_at: string;
  promo_codes: {
    type: string;
    discount_percent: number | null;
  };
}

export default async function SettingsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Fetch user profile with subscription tier
  const { data: profile } = await supabase
    .from('profiles')
    .select('subscription_tier, display_name')
    .eq('user_id', user.id)
    .single();

  const tier = profile?.subscription_tier || 'free';

  // Fetch redemption history
  const { data: redemptions } = await supabase
    .from('user_promo_codes')
    .select(`
      code,
      redeemed_at,
      promo_codes (
        type,
        discount_percent
      )
    `)
    .eq('user_id', user.id)
    .order('redeemed_at', { ascending: false });

  const redeemedCodes = (redemptions as RedeemedCode[] | null) || [];

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="text-3xl font-bold mb-8">Account Settings</h1>

      {/* Stripe Success/Canceled Banner */}
      <StripeStatusBanner />

      {/* Account Information */}
      <div className="mb-8 p-6 bg-card border border-border rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Account Information</h2>

        <div className="space-y-3">
          <div>
            <label className="text-sm text-muted-foreground">Email</label>
            <p className="text-base">{user.email}</p>
          </div>

          <div>
            <label className="text-sm text-muted-foreground">Subscription Tier</label>
            <div className="flex items-center gap-2 mt-1">
              {(tier === 'pro' || tier === 'lifetime') && <Crown className="w-4 h-4 text-yellow-500" />}
              <span className="text-base font-medium capitalize">
                {tier === 'lifetime' ? 'Lifetime' : tier}
              </span>
              {tier === 'lifetime' && (
                <span className="px-2 py-0.5 bg-gradient-to-r from-purple-500/20 to-pink-500/20 text-purple-600 dark:text-purple-400 text-xs rounded-full font-semibold">
                  Forever Yours
                </span>
              )}
              {tier === 'pro' && (
                <span className="px-2 py-0.5 bg-yellow-500/10 text-yellow-500 text-xs rounded-full">
                  Premium
                </span>
              )}
            </div>
            {tier === 'lifetime' && (
              <p className="text-xs text-muted-foreground mt-1">
                Thank you for being an early supporter! You have lifetime access to all premium features.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Upgrade to Pro Section */}
      <div className="mb-8">
        <UpgradeToProSection currentTier={tier} />
      </div>

      {/* Alert Management */}
      <div className="mb-8">
        <AlertManagementSection currentTier={tier} />
      </div>

      {/* Tag Management */}
      <div className="mb-8">
        <TagManagementSection />
      </div>

      {/* Promo Code Section - only show for free tier users */}
      {tier === 'free' && (
        <div className="mb-8 p-6 bg-card border border-border rounded-lg">
          <h2 className="text-xl font-semibold mb-2">Promo Code</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Have a promo code? Redeem it here to unlock premium features.
          </p>

          <PromoCodeInput />
        </div>
      )}

      {/* Redemption History */}
      {redeemedCodes.length > 0 && (
        <div className="p-6 bg-card border border-border rounded-lg">
          <h2 className="text-xl font-semibold mb-4">Redemption History</h2>

          <div className="space-y-3">
            {redeemedCodes.map((redemption) => (
              <div
                key={redemption.code}
                className="flex items-center justify-between p-3 bg-muted/50 rounded-md"
              >
                <div>
                  <p className="font-mono font-semibold">{redemption.code}</p>
                  <p className="text-xs text-muted-foreground">
                    {redemption.promo_codes.type === 'free_forever'
                      ? 'Lifetime Access'
                      : `${redemption.promo_codes.discount_percent}% Discount`}
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  {new Date(redemption.redeemed_at).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
