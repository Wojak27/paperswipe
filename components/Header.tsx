'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import AuthGateModal from './AuthGateModal';
import { Button } from './ui/button';

export default function Header() {
  const { isAuthenticated, user } = useAuthStore();
  const [showAuthModal, setShowAuthModal] = useState(false);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 bg-background border-b border-border">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-rose-500 shadow-inner" />
            <span className="font-semibold tracking-tight">PaperSwipe</span>
          </Link>
          <div className="flex items-center gap-4">
            {isAuthenticated ? (
              <>
                <Link href="/deck" className="text-sm hover:underline font-medium">
                  Swipe
                </Link>
                <Link href="/me/saved" className="text-sm hover:underline">
                  Saved
                </Link>
                <Link href="/me/projects" className="text-sm hover:underline">
                  Projects
                </Link>
                <span className="text-xs text-muted-foreground">
                  {user?.email}
                </span>
              </>
            ) : (
              <>
                <Link href="/try" className="text-sm hover:underline">
                  Try now
                </Link>
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setShowAuthModal(true)}
                >
                  Sign in
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </>
  );
}
