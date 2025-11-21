'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Check, Loader2, Sparkles, ArrowRight } from 'lucide-react';
import PromoCodeInput from '@/components/PromoCodeInput';

export default function ProPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpgrade = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/stripe/create-checkout-session', {
        method: 'POST',
      });

      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        setError('Failed to create checkout session. Please try again.');
      }
    } catch (err) {
      console.error('Error creating checkout session:', err);
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-12 max-w-2xl">
      <div className="text-center space-y-8">
        {/* Hero */}
        <div className="space-y-4">
          <div className="inline-block px-4 py-2 bg-gradient-to-r from-purple-100 to-pink-100 dark:from-purple-900/30 dark:to-pink-900/30 rounded-full text-purple-700 dark:text-purple-300 text-sm font-semibold">
            🚀 Alpha Special
          </div>
          <h1 className="text-4xl font-bold">Alpha Lifetime Access</h1>
          <p className="text-xl text-muted-foreground">
            Pay once, use forever. Special price for early supporters.
          </p>
        </div>

        {/* Pricing card */}
        <div className="border-2 border-primary rounded-2xl p-8 space-y-6 bg-card shadow-xl relative">
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-purple-600 to-pink-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
            🎉 Limited Time Offer
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-baseline justify-center gap-2">
              <h2 className="text-4xl font-bold">€29</h2>
              <span className="text-xl text-muted-foreground line-through">€99</span>
            </div>
            <p className="text-sm font-semibold text-primary">
              One-time payment • Lifetime access
            </p>
            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              After Alpha: €19/month subscription
            </p>
          </div>

          <ul className="space-y-3 text-left">
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Unlimited hot swipes (no 10/day limit)</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Unlimited bookmarks (no 5/day limit)</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Unlimited projects (free: 2 custom + 1 default)</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Unlimited papers per project (free: 20 papers/project)</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>5GB total storage for PDFs and previews</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span><strong>Smart Feed:</strong> AI-powered personalized paper recommendations</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span><strong>Vector Search:</strong> Find similar papers in your collection</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Priority support</span>
            </li>
          </ul>

          {/* Promo code section */}
          <div className="pt-6 border-t border-border">
            <h3 className="text-sm font-medium mb-3">Have a promo code?</h3>
            <PromoCodeInput />
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-md">
              <p className="text-sm text-red-500">{error}</p>
            </div>
          )}

          <div className="pt-4">
            <Button
              size="lg"
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
              onClick={handleUpgrade}
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Grab Lifetime Access
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground mt-2">
              Secure payment powered by Stripe
            </p>
          </div>
        </div>

        {/* Free tier */}
        <div className="pt-8 space-y-2">
          <h3 className="font-semibold">Free tier includes:</h3>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li>10 hot swipes per day</li>
            <li>5 bookmarks per day</li>
            <li>Unlimited skips</li>
            <li>2 custom projects + 1 default</li>
            <li>20 papers per project</li>
            <li>New & Relevant feed modes</li>
          </ul>
        </div>

        <div className="pt-4">
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
