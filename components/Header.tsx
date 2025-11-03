'use client';

import { useState } from 'react';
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
                  <Link href="/deck" className="gap-1.5">
                    <Heart className="h-4 w-4 fill-current" />
                    Swipe
                  </Link>
                </Button>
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
                    <Link href="/deck" className="gap-1.5">
                      <Heart className="h-4 w-4 fill-current" />
                      Swipe
                    </Link>
                  </Button>
                  <Link href="/me/saved" className="text-sm py-2 hover:text-primary" onClick={closeMobileMenu}>
                    Saved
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
