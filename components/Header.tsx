'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/lib/store';
import AuthGateModal from './AuthGateModal';
import { Button } from './ui/button';
import { createClient } from '@/lib/supabase/client';
import { LogOut, Menu, X, Heart } from 'lucide-react';
import StreakDisplay from './StreakDisplay';
import SearchBar from './SearchBar';

export default function Header() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hotCount, setHotCount] = useState(0);
  const hasFetchedHotCountRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    if (isAuthenticated && !hasFetchedHotCountRef.current) {
      hasFetchedHotCountRef.current = true;
      fetchHotCount(controller.signal);
    } else if (!isAuthenticated) {
      setHotCount(0);
      hasFetchedHotCountRef.current = false;
    }

    return () => {
      controller.abort();
    };
  }, [isAuthenticated]);

  // Expose method to increment hot count (called by Deck after successful hot interaction)
  useEffect(() => {
    const handleHotIncrement = () => {
      setHotCount(prev => prev + 1);
    };

    window.addEventListener('hot-interaction-success', handleHotIncrement);
    return () => window.removeEventListener('hot-interaction-success', handleHotIncrement);
  }, []);

  const fetchHotCount = async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/interactions/hot-count', { signal });
      if (signal?.aborted) return;
      const data = await response.json();
      setHotCount(data.count || 0);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Error fetching hot count:', error);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = '/';
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 bg-background border-b border-border">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-rose-500 shadow-inner" />
            <span className="font-semibold tracking-tight">PaperSwipe</span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-4">
            {isAuthenticated ? (
              <>
                <StreakDisplay />
                <SearchBar />
                <Button asChild size="sm" className="bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-md hover:shadow-lg transition-all">
                  <Link href="/deck" className="flex items-center gap-1.5">
                    <Heart className="h-4 w-4 fill-current" />
                    Swipe
                  </Link>
                </Button>
                <Link href="/me/saved" className="text-sm hover:underline flex items-center gap-1.5">
                  Today's Hot
                  {hotCount > 0 && (
                    <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full">
                      {hotCount}
                    </span>
                  )}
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
                <Link href="/pricing" className="text-sm hover:underline">
                  Pricing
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

          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            {isAuthenticated && (
              <>
                <SearchBar />
                <StreakDisplay />
              </>
            )}
            <button
              className="p-2"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-background">
            <nav className="container mx-auto px-4 py-4 flex flex-col gap-3">
              {isAuthenticated ? (
                <>
                  <Button asChild size="sm" className="bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-md hover:shadow-lg transition-all w-full" onClick={closeMobileMenu}>
                    <Link href="/deck" className="flex items-center gap-1.5">
                      <Heart className="h-4 w-4 fill-current" />
                      Swipe
                    </Link>
                  </Button>
                  <Link href="/me/saved" className="text-sm py-2 hover:text-primary flex items-center gap-1.5" onClick={closeMobileMenu}>
                    Today's Hot
                    {hotCount > 0 && (
                      <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full">
                        {hotCount}
                      </span>
                    )}
                  </Link>
                  <Link href="/me/projects" className="text-sm py-2 hover:text-primary" onClick={closeMobileMenu}>
                    Projects
                  </Link>
                  <Link href="/me/settings" className="text-sm py-2 hover:text-primary" onClick={closeMobileMenu}>
                    Settings
                  </Link>
                  <div className="border-t border-border pt-3 mt-2">
                    <p className="text-xs text-muted-foreground mb-3">{user?.email}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleLogout();
                        closeMobileMenu();
                      }}
                      className="w-full"
                    >
                      <LogOut className="h-4 w-4 mr-1" />
                      Logout
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Link href="/try" className="text-sm py-2 hover:text-primary" onClick={closeMobileMenu}>
                    Try now
                  </Link>
                  <Link href="/pricing" className="text-sm py-2 hover:text-primary" onClick={closeMobileMenu}>
                    Pricing
                  </Link>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      setShowAuthModal(true);
                      closeMobileMenu();
                    }}
                    className="w-full"
                  >
                    Sign in
                  </Button>
                </>
              )}
            </nav>
          </div>
        )}
      </header>

      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </>
  );
}
