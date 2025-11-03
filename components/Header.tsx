'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import AuthGateModal from './AuthGateModal';
import { Button } from './ui/button';
import { createClient } from '@/lib/supabase/client';
import { LogOut } from 'lucide-react';
import StreakDisplay from './StreakDisplay';

export default function Header() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const [showAuthModal, setShowAuthModal] = useState(false);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = '/';
  };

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
                <StreakDisplay />
                <Link href="/deck" className="text-sm hover:underline font-medium">
                  Swipe
                </Link>
                <Link href="/me/saved" className="text-sm hover:underline">
                  Saved
                </Link>
                <Link href="/me/projects" className="text-sm hover:underline">
                  Projects
                </Link>
                <Link href="/me/settings" className="text-sm hover:underline">
                  Settings
                </Link>
                <span className="text-xs text-muted-foreground">
                  {user?.email}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="text-xs"
                >
                  <LogOut className="h-4 w-4 mr-1" />
                  Logout
                </Button>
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
