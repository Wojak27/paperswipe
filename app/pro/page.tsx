'use client';

import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { Check } from 'lucide-react';
import PromoCodeInput from '@/components/PromoCodeInput';

export default function ProPage() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-2xl">
      <div className="text-center space-y-8">
        {/* Hero */}
        <div className="space-y-4">
          <h1 className="text-4xl font-bold">Go Pro</h1>
          <p className="text-xl text-muted-foreground">
            Unlimited swipes, unlimited projects
          </p>
        </div>

        {/* Pricing card */}
        <div className="border border-border rounded-2xl p-8 space-y-6 bg-card">
          <div className="space-y-2">
            <h2 className="text-3xl font-bold">$9/month</h2>
            <p className="text-sm text-muted-foreground">
              or $79/year (save 26%)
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
              <span>10GB total storage for PDFs and previews</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span><strong>Smart Feed:</strong> AI-powered personalized paper recommendations</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Intelligent exploration to discover new research areas</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Faster preview generation</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>Email alerts for new papers matching your interests</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
              <span>API access & integrations (coming soon)</span>
            </li>
          </ul>

          {/* Promo code section */}
          <div className="pt-6 border-t border-border">
            <h3 className="text-sm font-medium mb-3">Have a promo code?</h3>
            <PromoCodeInput />
          </div>

          <div className="pt-4">
            <Button size="lg" className="w-full" disabled>
              Coming soon
            </Button>
            <p className="text-xs text-muted-foreground mt-2">
              Pro features will be available once we exit beta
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
            <li>20 papers per project</li>
            <li>New & Relevant feed modes</li>
            <li>Category & seed-based discovery</li>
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
