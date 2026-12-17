"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore, useQuotaStore } from "@/lib/store";
import AuthGateModal from "@/components/authentication/AuthGateModal";
import { Button } from '@/components/ui/button';
import { createClient } from "@/lib/supabase/client";
import {
  LogOut,
  Menu,
  X,
  Home,
  Layers,
  Hourglass,
  Settings,
  Crown,
  FolderOpen,
} from "lucide-react";
import dynamic from "next/dynamic";

import ThemeToggle from "@/components/shared-ui/ThemeToggle";
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { setTag } from "@/lib/clarity";

// The header is on every page, but search only exists for signed-in console
// users. Loading it on demand keeps its dependencies (framer-motion, dialogs)
// out of the JavaScript that every visitor downloads.
const SearchBar = dynamic(() => import("@/components/search/SearchBar"), {
  ssr: false,
  // Same footprint as the collapsed desktop bar, so the header does not shift.
  loading: () => (
    <div className="h-[38px] w-[240px] sm:w-[300px] max-w-full rounded-full border border-border" aria-hidden />
  ),
});

export default function Header() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const { subscriptionTier, setQuota } = useQuotaStore();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const isLandingPage = pathname === "/";
  const isConsolePage = pathname?.startsWith("/console");
  // Decks mode: search lives at the top of the left rail (ConsoleSidebar), which
  // leaves nothing in the desktop header, so it is hidden to give the deck the
  // full height. Mobile keeps the header for its menu.
  const hideOnDesktop = isAuthenticated && pathname === "/console/deck";

  useEffect(() => {
    if (!isAuthenticated) return;

    const controller = new AbortController();
    fetchUserTier(controller.signal);

    return () => controller.abort();
  }, [isAuthenticated]);

  const fetchUserTier = async (signal?: AbortSignal) => {
    if (!user?.id) return;

    try {
      const supabase = createClient();

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("subscription_tier")
        .eq("user_id", user.id)
        .single();

      if (error) {
        console.error("[Header] Error fetching profile:", error);
        return;
      }

      if (signal?.aborted) return;

      const tier = profile?.subscription_tier || "free";
      setTag('subscription_tier', tier);
      setQuota(0, 0, tier as "free" | "pro" | "lifetime");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Error fetching user tier:", error);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = "/";
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  // Hide header on admin routes (admin has its own nav)
  if (pathname?.startsWith('/admin')) {
    return null;
  }

  return (
    <>
      <header
        className={`border-b ${isLandingPage ? "bg-[#f8f7f3] dark:bg-background" : "fixed left-0 right-0 z-40 bg-background"} ${isConsolePage ? "md:pl-12" : ""} ${hideOnDesktop ? "md:hidden" : ""}`}
        style={isLandingPage ? undefined : { top: "var(--header-top, 0px)" }}
      >
        <div className={`mx-auto flex items-center justify-between ${isLandingPage ? "min-h-14 max-w-6xl gap-5 px-5 py-2 sm:px-8" : "h-14 max-w-screen-xl px-4"}`}>
          {/* Left section - Logo (hidden on desktop console pages since sidebar has it) */}
          <div className={`hidden md:flex items-center gap-4 ${isLandingPage ? "shrink-0" : "flex-1"} ${isConsolePage ? 'invisible' : ''}`}>
            <Link href="/" className="flex items-center gap-2">
              <div className="h-7 w-7">
                <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
              </div>
              <span className="font-semibold tracking-tight">PaperSwipe</span>
            </Link>
          </div>

          {/* Mobile Logo */}
          <Link
            href="/"
            className="md:hidden flex items-center gap-2"
          >
            <div className="h-7 w-7">
              <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
            </div>
            {!isConsolePage && <span className="font-semibold tracking-tight text-sm">PaperSwipe</span>}
          </Link>

          {/* Center section - Search bar (desktop, authenticated only, not on landing) */}
          {isAuthenticated && isConsolePage && !hideOnDesktop && (
            <div className="hidden md:flex justify-center flex-1 mx-2">
              <SearchBar />
            </div>
          )}

          {/* Right section - Desktop Navigation */}
          <div className={`hidden md:flex items-center gap-4 justify-end ${isLandingPage ? "flex-wrap" : "flex-1"}`}>
            {(!isAuthenticated || !isConsolePage) && (
              <>
                {isLandingPage && <Link href="#workflow" className="whitespace-nowrap text-sm hover:underline">How it works</Link>}
                {!isLandingPage && (
                  <Link href="/" className="text-sm hover:underline">
                    Try now
                  </Link>
                )}
                <Link
                  href="/pricing"
                  className={`text-sm hover:underline ${
                    pathname === "/pricing" ? "underline font-semibold" : ""
                  }`}
                >
                  Pricing
                </Link>
                <Link
                  href="/about"
                  className={`text-sm hover:underline ${
                    pathname === "/about" ? "underline font-semibold" : ""
                  }`}
                >
                  About
                </Link>
                <Link
                  href="/contact"
                  className={`text-sm hover:underline ${
                    pathname === "/contact" ? "underline font-semibold" : ""
                  }`}
                >
                  Contact
                </Link>
                <ThemeToggle />
                {isAuthenticated ? (
                  <Button
                    asChild
                    size="sm"
                    className="bg-[#176b60] text-white hover:bg-[#12564d]"
                  >
                    <Link href="/console">Go to Console</Link>
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setShowAuthModal(true)}
                  >
                    Sign in
                  </Button>
                )}
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center gap-2">
            <button
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mobile Side Drawer */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="right" className="w-[280px] p-0">
            <nav className="flex flex-col h-full">
              {/* Drawer Header */}
              <div className="flex items-center justify-between p-4 border-b border-border">
                <Link href="/" className="flex items-center gap-2" onClick={closeMobileMenu}>
                  <div className="h-7 w-7">
                    <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
                  </div>
                  <span className="font-semibold tracking-tight">PaperSwipe</span>
                </Link>
                <button
                  className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md hover:bg-accent transition-colors"
                  onClick={closeMobileMenu}
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {isAuthenticated && isConsolePage ? (
                <>
                  {/* Search */}
                  <div className="p-3 border-b border-border">
                    <SearchBar isExpanded={true} fullWidth />
                  </div>

                  {/* Primary Nav */}
                  <div className="flex flex-col p-2">
                    <Link
                      href="/console/deck"
                      className="flex items-center justify-center gap-2 bg-[#176b60] text-white hover:bg-[#12564d] w-full h-11 rounded-md text-sm font-medium"
                      onClick={closeMobileMenu}
                    >
                      <Layers className="h-4 w-4" />
                      Decks
                    </Link>
                  </div>
                  <div className="flex flex-col">
                    <Link
                      href="/console"
                      aria-current={pathname === "/console" ? "page" : undefined}
                      className="flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent aria-[current=page]:bg-accent"
                      onClick={closeMobileMenu}
                    >
                      <Home className="h-4 w-4" />
                      Home
                    </Link>
                    <Link
                      href="/console/saved"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/console/saved"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Hourglass className="h-4 w-4" />
                      Review
                    </Link>
                    <Link
                      href="/console/projects"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname?.startsWith("/console/projects")
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <FolderOpen className="h-4 w-4" />
                      Collections
                    </Link>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border my-1" />

                  {/* Secondary Nav */}
                  <div className="flex flex-col">
                    <Link
                      href="/console/settings"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/console/settings"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Settings className="h-4 w-4" />
                      Settings
                    </Link>
                    {subscriptionTier === "free" && (
                      <Link
                        href="/pricing"
                        className="flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors text-teal-600 dark:text-teal-400"
                        onClick={closeMobileMenu}
                      >
                        <Crown className="h-4 w-4" />
                        Get Pro
                      </Link>
                    )}
                    <div className="flex items-center justify-between py-3 px-4 text-sm">
                      <span className="text-muted-foreground">Theme</span>
                      <ThemeToggle />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-auto border-t border-border p-4">
                    <p className="text-xs text-muted-foreground mb-3 truncate">
                      {user?.email}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleLogout();
                        closeMobileMenu();
                      }}
                      className="w-full text-red-600"
                    >
                      <LogOut className="h-4 w-4 mr-1" />
                      Logout
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  {/* Marketing Nav (unauthenticated, or authenticated on landing page) */}
                  <div className="flex flex-col">
                    {!isLandingPage && (
                      <Link
                        href="/"
                        className="flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors"
                        onClick={closeMobileMenu}
                      >
                        Try now
                      </Link>
                    )}
                    <Link
                      href="/pricing"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/pricing"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Pricing
                    </Link>
                    <Link
                      href="/about"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/about"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      About
                    </Link>
                    <Link
                      href="/contact"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/contact"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Contact
                    </Link>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border my-1" />

                  <div className="flex flex-col">
                    <Link
                      href="/privacy"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/privacy"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      href="/terms"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/terms"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Terms of Service
                    </Link>
                    <div className="flex items-center justify-between py-3 px-4 text-sm">
                      <span className="text-muted-foreground">Theme</span>
                      <ThemeToggle />
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="mt-auto border-t border-border p-4">
                    {isAuthenticated ? (
                      <Link
                        href="/console"
                        className="flex items-center justify-center gap-2 bg-[#176b60] text-white hover:bg-[#12564d] w-full h-11 rounded-md text-sm font-medium"
                        onClick={closeMobileMenu}
                      >
                        Go to Console
                      </Link>
                    ) : (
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
                    )}
                  </div>
                </>
              )}
            </nav>
          </SheetContent>
        </Sheet>
      </header>

      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </>
  );
}
