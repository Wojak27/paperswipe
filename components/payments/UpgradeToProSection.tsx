'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Crown, Check, Loader2 } from 'lucide-react';
import { trackEvent } from '@/lib/clarity';

interface UpgradeToProSectionProps {
  currentTier: string;
}

export default function UpgradeToProSection({ currentTier }: UpgradeToProSectionProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpgrade = async () => {
    trackEvent('upgrade_clicked');
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
      });

      const data = await response.json();

      if (data.url) {
        // Redirect to Stripe Checkout
        window.location.href = data.url;
      } else {
        setError('Failed to create checkout session. Please try again.');
      }
    } catch (error) {
      console.error('Error creating checkout session:', error);
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // If already Pro or Beta Lifetime, don't show anything (info is in Account Information section)
  if (currentTier === 'pro' || currentTier === 'lifetime') {
    return null;
  }

  // Free tier - show upgrade CTA
  return (
    <div className="p-6 bg-card border border-border rounded-lg">
      <div className="flex items-center gap-2 mb-2">
        <Crown className="w-6 h-6 text-yellow-500" />
        <h2 className="text-xl font-semibold">Upgrade to Pro</h2>
      </div>

      <p className="text-sm text-muted-foreground mb-4">
        Lock in the Beta price — yours to keep forever
      </p>

      <div className="mb-6 space-y-3">
        <div className="flex items-start gap-2">
          <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Smart Mode</p>
            <p className="text-xs text-muted-foreground">
              AI-powered recommendations using vector embeddings for better paper discovery
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Unlimited Projects</p>
            <p className="text-xs text-muted-foreground">
              Create unlimited project collections to organize your research
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Priority Support</p>
            <p className="text-xs text-muted-foreground">
              Get faster responses from our support team
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Early Access</p>
            <p className="text-xs text-muted-foreground">
              Be the first to try new features and improvements
            </p>
          </div>
        </div>
      </div>

      <div className="mb-4 p-4 bg-gradient-to-r from-teal-500/10 to-emerald-500/10 border border-teal-500/20 rounded-md">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="text-3xl font-bold">€4.99</span>
          <span className="text-muted-foreground">/month</span>
        </div>
        <p className="text-sm font-medium text-teal-600 dark:text-teal-400">Locked in forever at this price</p>
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">After Beta: €9.99/month</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-md">
          <p className="text-sm text-red-500">{error}</p>
        </div>
      )}

      <Button
        onClick={handleUpgrade}
        disabled={loading}
        className="w-full bg-gradient-to-r from-teal-600 to-emerald-500 hover:from-teal-700 hover:to-emerald-600 text-white"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            <Crown className="w-4 h-4 mr-2" />
            Start Pro — €4.99/mo
          </>
        )}
      </Button>

      <p className="text-xs text-center text-muted-foreground mt-3">
        Secure payment powered by Stripe
      </p>
    </div>
  );
}
