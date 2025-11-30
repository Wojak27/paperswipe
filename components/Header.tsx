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
} from "lucide-react";
import StreakDisplay from "./StreakDisplay";
import SearchBar from "./SearchBar";

export default function Header() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const { subscriptionTier, setQuota } = useQuotaStore();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hotCount, setHotCount] = useState(0);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [mobileSearchExpanded, setMobileSearchExpanded] = useState(false);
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

  return (
    <>
      <header
        className="fixed left-0 right-0 z-40 bg-background border-b border-border transition-[top] duration-300"
        style={{ top: "var(--header-top, 0px)" }}
      >
        <div className="max-w-screen-xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link
            href="/"
            className={`flex items-center gap-2 transition-all duration-300 md:transition-none ${
              mobileSearchExpanded
                ? "md:translate-x-0 -translate-x-12"
                : "translate-x-0"
            }`}
            style={{
              transitionTimingFunction: mobileSearchExpanded
                ? "cubic-bezier(0.68, -0.55, 0.265, 1.55)"
                : "ease-out",
            }}
          >
            <div className="h-7 w-7">
              <img src="/icon-192.png" alt="PaperSwipe" />
            </div>
            <span
              className={`font-semibold tracking-tight hidden md:inline transition-opacity duration-200 ${
                mobileSearchExpanded
                  ? "md:opacity-100 opacity-0"
                  : "opacity-100"
              }`}
            >
              PaperSwipe
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-4">
            {isAuthenticated ? (
              <>
                <StreakDisplay />
                <SearchBar />
                <Button
                  asChild
                  size="sm"
                  className={`bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-md hover:shadow-lg transition-all ${
                    pathname === "/deck"
                      ? "ring-2 ring-white ring-offset-2"
                      : ""
                  }`}
                >
                  <Link href="/deck" className="flex items-center gap-1.5">
                    <Layers className="h-4 w-4" />
                    Deck
                  </Link>
                </Button>
                <Link
                  href="/me/saved"
                  className={`text-sm hover:underline flex items-center gap-1.5 ${
                    pathname === "/me/saved" ? "underline font-semibold" : ""
                  }`}
                >
                  <Flame className="h-4 w-4" />
                  Today's Hot
                  {hotCount > 0 && (
                    <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full">
                      {hotCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/me/projects"
                  className={`text-sm hover:underline ${
                    pathname?.startsWith("/me/projects")
                      ? "underline font-semibold"
                      : ""
                  }`}
                >
                  Projects
                </Link>
                <Link
                  href="/leaderboard"
                  className={`text-sm hover:underline flex items-center gap-1.5 ${
                    pathname === "/leaderboard" ? "underline font-semibold" : ""
                  }`}
                >
                  <Trophy className="h-4 w-4" />
                  Leaderboard
                </Link>
                <div className="relative" ref={userMenuRef}>
                  <button
                    onClick={() => setShowUserMenu(!showUserMenu)}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                  >
                    {user?.email}
                    <ChevronDown className="h-3 w-3" />
                  </button>

                  {showUserMenu && (
                    <div className="absolute top-full right-0 mt-2 w-48 bg-popover border rounded-lg shadow-lg py-1 z-50">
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
                <Link href="/try" className="text-sm hover:underline">
                  Try now
                </Link>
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
                <div
                  className={`${
                    mobileSearchExpanded
                      ? "absolute left-1/2 -translate-x-1/2"
                      : ""
                  }`}
                >
                  <SearchBar
                    isExpanded={mobileSearchExpanded}
                    onExpandChange={setMobileSearchExpanded}
                  />
                </div>
                {!mobileSearchExpanded && <StreakDisplay />}
              </>
            )}
            {!mobileSearchExpanded && (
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
            )}
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-background">
            <nav className="container mx-auto px-4 py-4 flex flex-col gap-3">
              {isAuthenticated ? (
                <>
                  <Button
                    asChild
                    size="sm"
                    className="bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-md hover:shadow-lg transition-all w-full"
                    onClick={closeMobileMenu}
                  >
                    <Link href="/deck" className="flex items-center gap-1.5">
                      <Layers className="h-4 w-4" />
                      Deck
                    </Link>
                  </Button>
                  <Link
                    href="/me/saved"
                    className={`text-sm py-2 hover:text-primary flex items-center gap-1.5 ${
                      pathname === "/me/saved"
                        ? "font-semibold text-primary"
                        : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    <Flame className="h-4 w-4" />
                    Today's Hot
                    {hotCount > 0 && (
                      <span className="bg-red-500 text-white text-xs font-medium px-1.5 py-0.5 rounded-full">
                        {hotCount}
                      </span>
                    )}
                  </Link>
                  <Link
                    href="/me/projects"
                    className={`text-sm py-2 hover:text-primary ${
                      pathname?.startsWith("/me/projects")
                        ? "font-semibold text-primary"
                        : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    Projects
                  </Link>
                  <Link
                    href="/leaderboard"
                    className={`text-sm py-2 hover:text-primary flex items-center gap-1.5 ${
                      pathname === "/leaderboard"
                        ? "font-semibold text-primary"
                        : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    <Trophy className="h-4 w-4" />
                    Leaderboard
                  </Link>
                  <div className="border-t border-border pt-3 mt-2">
                    <p className="text-xs text-muted-foreground mb-3">
                      {user?.email}
                    </p>
                    <Link
                      href="/me/settings"
                      className="block px-4 py-2 text-sm hover:bg-accent transition-colors rounded"
                      onClick={closeMobileMenu}
                    >
                      <Settings className="h-4 w-4 inline mr-2" />
                      Settings
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleLogout();
                        closeMobileMenu();
                      }}
                      className="w-full mt-2 text-red-600"
                    >
                      <LogOut className="h-4 w-4 mr-1" />
                      Logout
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Link
                    href="/try"
                    className="text-sm py-2 hover:text-primary"
                    onClick={closeMobileMenu}
                  >
                    Try now
                  </Link>
                  <Link
                    href="/leaderboard"
                    className={`text-sm py-2 hover:text-primary ${
                      pathname === "/leaderboard"
                        ? "font-semibold text-primary"
                        : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    Leaderboard
                  </Link>
                  <Link
                    href="/pricing"
                    className={`text-sm py-2 hover:text-primary ${
                      pathname === "/pricing"
                        ? "font-semibold text-primary"
                        : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    Pricing
                  </Link>
                  <Link
                    href="/about"
                    className={`text-sm py-2 hover:text-primary ${
                      pathname === "/about" ? "font-semibold text-primary" : ""
                    }`}
                    onClick={closeMobileMenu}
                  >
                    About
                  </Link>
                  <div className="border-t border-border pt-3 mt-2">
                    <Link
                      href="/privacy"
                      className={`text-sm py-2 hover:text-primary block ${
                        pathname === "/privacy"
                          ? "font-semibold text-primary"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      href="/terms"
                      className={`text-sm py-2 hover:text-primary block ${
                        pathname === "/terms"
                          ? "font-semibold text-primary"
                          : ""
                      }`}
                      onClick={closeMobileMenu}
                    >
                      Terms of Service
                    </Link>
                  </div>
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      setShowAuthModal(true);
                      closeMobileMenu();
                    }}
                    className="w-full mt-2"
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
