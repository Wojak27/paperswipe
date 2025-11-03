'use client';

import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function PaywallCard() {
  return (
    <div className="max-w-md mx-auto bg-card border border-border rounded-2xl shadow-xl p-8 text-center space-y-4">
      <h2 className="text-2xl font-bold">You've hit your limit for today</h2>
      <p className="text-muted-foreground">
        Come back tomorrow for more swipes, or upgrade to Pro for unlimited access.
      </p>

      <div className="space-y-2 pt-4">
        <Button asChild size="lg" className="w-full">
          <Link href="/pro">
            Go Pro
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link href="/">
            Back to home
          </Link>
        </Button>
      </div>
    </div>
  );
}
