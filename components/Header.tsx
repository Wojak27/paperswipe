"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthStore, useQuotaStore } from "@/lib/store";
import AuthGateModal from "./AuthGateModal";
import { Button } from "./ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  LogOut,
  Menu,
  X,
  Layers,
  Flame,
  ChevronDown,
  Settings,
  Trophy,
  Crown,
  FolderOpen,
  User,
} from "lucide-react";
import StreakDisplay from "./StreakDisplay";
import SearchBar from "./SearchBar";
import ThemeToggle from "./ThemeToggle";
import { Sheet, SheetContent } from "./ui/sheet";

export default function Header() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const { subscriptionTier, setQuota } = useQuotaStore();
  const [headerHovered, setHeaderHovered] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hotCount, setHotCount] = useState(0);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const hasFetchedHotCountRef = useRef(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const controller = new AbortController();

    if (isAuthenticated && !hasFetchedHotCountRef.current) {
      hasFetchedHotCountRef.current = true;
      fetchHotCount(controller.signal);
      fetchUserTier(controller.signal);
    } else if (!isAuthenticated) {
      setHotCount(0);
      hasFetchedHotCountRef.current = false;
    }

    return () => {
      controller.abort();
    };
  }, [isAuthenticated]);

  // Fetch hot count when user likes an article (called by Deck after successful hot interaction)
  useEffect(() => {
    const handleHotInteraction = () => {
      fetchHotCount();
    };

    window.addEventListener("hot-interaction-success", handleHotInteraction);
    return () =>
      window.removeEventListener(
        "hot-interaction-success",
        handleHotInteraction
      );
  }, []);

  // Click outside handler for user menu dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchHotCount = async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/interactions/hot-count", { signal });
      if (signal?.aborted) return;
      const data = await response.json();
      setHotCount(data.count || 0);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Error fetching hot count:", error);
    }
  };

  const fetchUserTier = async (signal?: AbortSignal) => {
    try {
      const supabase = createClient();

      // Get the current user
      const { data: { user: currentUser } } = await supabase.auth.getUser();

      if (!currentUser) {
        console.log("[Header] No authenticated user found");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("subscription_tier")
        .eq("user_id", currentUser.id)
        .single();

      if (error) {
        console.error("[Header] Error fetching profile:", error);
        return;
      }

      if (signal?.aborted) return;

      const tier = profile?.subscription_tier || "free";
      console.log("[Header] Fetched tier from DB:", tier, profile);
      // Update the quota store with the tier (keep existing quota values)
      setQuota(0, 0, tier as "free" | "pro" | "lifetime");
      console.log("[Header] Updated quota store with tier:", tier);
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
        className={`fixed left-0 right-0 z-40 transition-all duration-300 ${
          pathname === "/" && !isAuthenticated
            ? headerHovered
              ? "bg-background/95 backdrop-blur-md border-b border-border"
              : "bg-transparent border-b border-transparent"
            : "bg-background border-b border-border"
        }`}
        style={{ top: "var(--header-top, 0px)" }}
        onMouseEnter={() => setHeaderHovered(true)}
        onMouseLeave={() => setHeaderHovered(false)}
      >
        <div className={`max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between transition-opacity duration-300 ${
          pathname === "/" && !isAuthenticated && !headerHovered ? "opacity-40" : "opacity-100"
        }`}>
          {/* Left section - Logo and some nav items */}
          <div className="hidden md:flex items-center gap-4 flex-1">
            <Link href="/" className="flex items-center gap-2">
              <div className="h-7 w-7">
                <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
              </div>
              <span className="font-semibold tracking-tight">PaperSwipe</span>
            </Link>
            {isAuthenticated && (
              <>
                <StreakDisplay />
                <Button
                  asChild
                  size="sm"
                  className={`bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 dark:from-pink-600 dark:to-rose-600 dark:hover:from-pink-700 dark:hover:to-rose-700 text-white shadow-md hover:shadow-lg transition-all ${
                    pathname === "/deck"
                      ? "ring-2 ring-white ring-offset-2"
                      : ""
                  }`}
                >
                  <Link href="/deck" className="flex items-center gap-1.5">
                    <Layers className="h-4 w-4" />
                    <span className={`${pathname === "/deck" ? "" : "hidden lg:inline"}`}>Decks</span>
                  </Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile Logo */}
          <Link
            href="/"
            className="md:hidden flex items-center gap-2"
          >
            <div className="h-7 w-7">
              <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
            </div>
            <span className="font-semibold tracking-tight text-sm">PaperSwipe</span>
          </Link>

          {/* Center section - Search bar (desktop, authenticated only) */}
          {isAuthenticated && (
            <div className="hidden md:flex justify-center flex-1 mx-2">
              <SearchBar />
            </div>
          )}

          {/* Right section - Desktop Navigation */}
          <div className="hidden md:flex items-center gap-4 flex-1 justify-end">
            {isAuthenticated ? (
              <>
                <Link
                  href="/me/saved"
                  className={`text-sm hover:underline flex items-center gap-1.5 ${
                    pathname === "/me/saved" ? "underline font-semibold" : ""
                  }`}
                  title="Hot"
                >
                  <Flame className="h-4 w-4" />
                  <span className={`${pathname === "/me/saved" ? "" : "hidden lg:inline"}`}>Hot</span>
                  {hotCount > 0 && (
                    <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full">
                      {hotCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/me/projects"
                  className={`text-sm hover:underline flex items-center gap-1.5 ${
                    pathname?.startsWith("/me/projects")
                      ? "underline font-semibold"
                      : ""
                  }`}
                  title="Projects"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span className={`${pathname?.startsWith("/me/projects") ? "" : "hidden lg:inline"}`}>Projects</span>
                </Link>
                <ThemeToggle />
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="flex items-center gap-1 p-1.5 rounded-full hover:bg-accent transition-colors"
                    aria-label="User menu"
                  >
                    <User className="h-5 w-5 text-muted-foreground" />
                    <ChevronDown className="h-3 w-3 text-muted-foreground" />
                  </button>

                  {showUserMenu && (
                    <div className="absolute top-full right-0 mt-2 w-52 bg-popover border rounded-lg shadow-lg py-1 z-50">
                      <div className="px-4 py-2 border-b border-border">
                        <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                      </div>
                      {subscriptionTier === "free" && (
                        <Link
                          href="/pricing"
                          className="block mx-2 my-2 px-4 py-2 text-sm text-center rounded bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-medium transition-all"
                          onClick={() => setShowUserMenu(false)}
                        >
                          <Crown className="h-4 w-4 inline mr-2" />
                          Get Pro
                        </Link>
                      )}
                      <Link
                        href="/me/settings"
                        className="block px-4 py-2 text-sm hover:bg-accent transition-colors"
                        onClick={() => setShowUserMenu(false)}
                      >
                        <Settings className="h-4 w-4 inline mr-2" />
                        Settings
                      </Link>
                      <button
                        onClick={() => {
                          handleLogout();
                          setShowUserMenu(false);
                        }}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-accent transition-colors text-red-600"
                      >
                        <LogOut className="h-4 w-4 inline mr-2" />
                        Logout
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {pathname !== "/" && (
                  <Link href="/" className="text-sm hover:underline">
                    Try now
                  </Link>
                )}
                <Link
                  href="/leaderboard"
                  className={`text-sm hover:underline ${
                    pathname === "/leaderboard" ? "underline font-semibold" : ""
                  }`}
                >
                  Leaderboard
                </Link>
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
                  href="/privacy"
                  className={`text-sm hover:underline ${
                    pathname === "/privacy" ? "underline font-semibold" : ""
                  }`}
                >
                  Privacy
                </Link>
                <Link
                  href="/terms"
                  className={`text-sm hover:underline ${
                    pathname === "/terms" ? "underline font-semibold" : ""
                  }`}
                >
                  Terms
                </Link>
                <ThemeToggle />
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
            {isAuthenticated && <StreakDisplay />}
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

              {isAuthenticated ? (
                <>
                  {/* Search */}
                  <div className="p-3 border-b border-border">
                    <SearchBar isExpanded={true} fullWidth />
                  </div>

                  {/* Primary Nav */}
                  <div className="flex flex-col p-2">
                    <Button
                      asChild
                      size="sm"
                      className="bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 dark:from-pink-600 dark:to-rose-600 dark:hover:from-pink-700 dark:hover:to-rose-700 text-white shadow-md hover:shadow-lg transition-all w-full h-11"
                      onClick={closeMobileMenu}
                    >
                      <Link href="/deck" className="flex items-center gap-2">
                        <Layers className="h-4 w-4" />
                        Decks
                      </Link>
                    </Button>
                  </div>
                  <div className="flex flex-col">
                    <Link
                      href="/me/saved"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/me/saved"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Flame className="h-4 w-4" />
                      Hot
                      {hotCount > 0 && (
                        <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full ml-auto">
                          {hotCount}
                        </span>
                      )}
                    </Link>
                    <Link
                      href="/me/projects"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname?.startsWith("/me/projects")
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <FolderOpen className="h-4 w-4" />
                      Projects
                    </Link>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-border my-1" />

                  {/* Secondary Nav */}
                  <div className="flex flex-col">
                    <Link
                      href="/me/settings"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/me/settings"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Settings className="h-4 w-4" />
                      Settings
                    </Link>
                    <Link
                      href="/leaderboard"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/leaderboard"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Trophy className="h-4 w-4" />
                      Leaderboard
                    </Link>
                    {subscriptionTier === "free" && (
                      <Link
                        href="/pricing"
                        className="flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors text-purple-600 dark:text-purple-400"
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
                  {/* Unauthenticated Nav */}
                  <div className="flex flex-col">
                    {pathname !== "/" && (
                      <Link
                        href="/"
                        className="flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors"
                        onClick={closeMobileMenu}
                      >
                        Try now
                      </Link>
                    )}
                    <Link
                      href="/leaderboard"
                      className={`flex items-center gap-3 py-3 px-4 text-sm hover:bg-accent transition-colors ${
                        pathname === "/leaderboard"
                          ? "font-semibold text-primary bg-primary/5"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      <Trophy className="h-4 w-4" />
                      Leaderboard
                    </Link>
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
