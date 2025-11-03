'use client';

import { Button } from '@/components/ui/button';
import { Check, Zap, Infinity, BookmarkCheck, Star } from 'lucide-react';
import Link from 'next/link';

export default function PaywallCard() {
  const benefits = [
    {
      icon: Infinity,
      title: 'Unlimited swipes',
      description: 'Never hit a daily limit again'
    },
    {
      icon: BookmarkCheck,
      title: 'Unlimited bookmarks',
      description: 'Save as many papers as you want'
    },
    {
      icon: Zap,
      title: 'Early access',
      description: 'Get new features before everyone else'
    },
    {
      icon: Star,
      title: 'Priority support',
      description: 'Get help when you need it'
    }
  ];

  return (
    <div className="max-w-lg mx-auto bg-card border border-border rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-rose-500 mb-2">
          <Zap className="h-8 w-8 text-white" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold">You've hit your daily limit</h2>
        <p className="text-muted-foreground text-sm sm:text-base">
          Upgrade to Pro for unlimited access and exclusive features
        </p>
      </div>

      <div className="space-y-3 py-4">
        {benefits.map((benefit, index) => {
          const Icon = benefit.icon;
          return (
            <div key={index} className="flex items-start gap-3 p-3 rounded-lg hover:bg-secondary/50 transition-colors">
              <div className="flex-shrink-0 mt-0.5">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Icon className="h-4 w-4 text-primary" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm sm:text-base">{benefit.title}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground">{benefit.description}</p>
              </div>
              <Check className="h-5 w-5 text-green-500 flex-shrink-0 mt-1" />
            </div>
          );
        })}
      </div>

      <div className="space-y-2 pt-2">
        <Button asChild size="lg" className="w-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 hover:from-indigo-600 hover:via-fuchsia-600 hover:to-rose-600">
          <Link href="/pro">
            Upgrade to Pro
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link href="/">
            Maybe later
          </Link>
        </Button>
      </div>
    </div>
  );
}
