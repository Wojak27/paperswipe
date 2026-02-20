'use client';

import { useQuotaStore, useAuthStore } from '@/lib/store';

export default function SwipeMeter() {
  const { rightsUsed, rightsLimit, bookmarksUsed, bookmarksLimit, subscriptionTier } = useQuotaStore();
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return (
      <div className="text-center text-xs text-muted-foreground">
        Sign in to track & save
      </div>
    );
  }

  const isPro = subscriptionTier === 'pro' || subscriptionTier === 'lifetime' || subscriptionTier === 'ultra';

  return (
    <div className="flex items-center gap-4 text-xs">
      <div className="flex items-center gap-1">
        <span className="text-red-500">❤️</span>
        <span className="font-medium">
          {isPro ? rightsUsed : `${rightsUsed}/${rightsLimit}`}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <span className="text-blue-500">🔖</span>
        <span className="font-medium">
          {isPro ? bookmarksUsed : `${bookmarksUsed}/${bookmarksLimit}`}
        </span>
      </div>
    </div>
  );
}
