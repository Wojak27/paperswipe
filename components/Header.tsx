'use client';

import Link from 'next/link';
import { useAuthStore } from '@/lib/store';

export default function Header() {
  const { isAuthenticated, user } = useAuthStore();

  return (
    <header className="fixed top-0 left-0 right-0 z-40 bg-background border-b border-border">
      <div className="container mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/" className="text-lg font-bold">
          arXiv Swipe
        </Link>
        <div className="flex items-center gap-4">
          {isAuthenticated ? (
            <>
              <Link href="/me/saved" className="text-sm hover:underline">
                Saved
              </Link>
              <span className="text-xs text-muted-foreground">
                {user?.email}
              </span>
            </>
          ) : (
            <Link href="/try" className="text-sm hover:underline">
              Try now
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
