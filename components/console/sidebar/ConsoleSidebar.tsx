'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore, useQuotaStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import {
  Home,
  Layers,
  Hourglass,
  FolderOpen,
  Settings,
  LogOut,
  Crown,
  Search,
} from 'lucide-react';
import ThemeToggle from '@/components/shared-ui/ThemeToggle';
import dynamic from 'next/dynamic';
import { Dialog, DialogContent } from '@/components/ui/dialog';

// Loaded on first open: keeps search (and framer-motion with it) out of the
// JavaScript every page downloads for this always-mounted sidebar.
const SearchBar = dynamic(() => import('@/components/search/SearchBar'), {
  ssr: false,
  loading: () => (
    <div className="h-[58px] w-full rounded-full border border-border bg-background shadow-2xl" aria-hidden />
  ),
});

const TOOLTIP_CLASS =
  'pointer-events-none absolute left-full ml-2 px-2 py-1 rounded bg-popover border border-border text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 shadow-md';

function SidebarItem({
  href,
  icon: Icon,
  label,
  active,
  badge,
}: {
  href: string;
  icon: React.ElementType;
  label: string;
  active: boolean;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex items-center justify-center w-10 h-10 rounded-md transition-colors ${
        active
          ? 'bg-accent text-foreground'
          : 'text-muted-foreground hover:text-foreground hover:bg-accent'
      }`}
    >
      <Icon className="h-[22px] w-[22px]" />
      {badge != null && badge > 0 && (
        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1">
          {badge}
        </span>
      )}
      <span className="pointer-events-none absolute left-full ml-2 px-2 py-1 rounded bg-popover border border-border text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 shadow-md">
        {label}
      </span>
    </Link>
  );
}

export default function ConsoleSidebar() {
  const { isAuthenticated, user, setUser } = useAuthStore();
  const { subscriptionTier } = useQuotaStore();
  const pathname = usePathname();
  const [hotCount, setHotCount] = useState(0);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const isConsolePage = pathname?.startsWith('/console');
  // Leaving the page closes the panel. (Navigations that stay on this path, like
  // creating a deck from a result, are reported by SearchBar through onClose.)
  useEffect(() => {
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isConsolePage || !isAuthenticated) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConsolePage, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setHotCount(0);
      return;
    }

    const controller = new AbortController();
    fetch('/api/interactions/hot-count', { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => setHotCount(d.count || 0))
      .catch(() => {});

    return () => controller.abort();
  }, [isAuthenticated]);

  useEffect(() => {
    const handler = () => setHotCount((prev) => prev + 1);
    window.addEventListener('hot-interaction-success', handler);
    return () => window.removeEventListener('hot-interaction-success', handler);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!isAuthenticated || !isConsolePage) return null;

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = '/';
  };

  return (
    <aside
      className="hidden md:flex fixed left-0 bottom-0 z-50 w-12 flex-col items-center py-3 gap-1 bg-background border-r border-border"
      // Start below the beta banner when it is showing, instead of sliding under it.
      style={{ top: 'var(--header-top, 0px)' }}
    >
      {/* Logo */}
      <Link
        href="/"
        className="group relative flex items-center justify-center w-10 h-10 rounded-md mb-2 hover:bg-accent transition-colors"
      >
        <div className="h-7 w-7">
          <img src="/icon-192.png" alt="PaperSwipe" className="dark:invert dark:brightness-200" />
        </div>
        <span className="pointer-events-none absolute left-full ml-2 px-2 py-1 rounded bg-popover border border-border text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 shadow-md">
          PaperSwipe website
        </span>
      </Link>

      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        aria-label="Search papers"
        aria-haspopup="dialog"
        aria-expanded={searchOpen}
        className={`group relative flex items-center justify-center w-10 h-10 rounded-md transition-colors ${
          searchOpen
            ? 'bg-accent text-foreground'
            : 'text-muted-foreground hover:text-foreground hover:bg-accent'
        }`}
      >
        <Search className="h-[22px] w-[22px]" />
        <span className={TOOLTIP_CLASS}>Search · ⌘K</span>
      </button>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        {/* Only the bar is positioned (centred, nudged up like Spotlight to leave room);
            results drop down from it, so it never jumps as they load. */}
        <DialogContent
          role="dialog"
          aria-label="Search papers"
          className="max-w-lg -translate-y-[12vh] gap-0 overflow-visible border-0 bg-transparent p-0 shadow-none"
        >
          <SearchBar
            isExpanded
            fullWidth
            placement="spotlight"
            onClose={() => setSearchOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <SidebarItem href="/console" icon={Home} label="Home" active={pathname === '/console'} />
      {/* Nav items */}
      <SidebarItem
        href="/console/deck"
        icon={Layers}
        label="Decks"
        active={pathname === '/console/deck'}
      />
      <SidebarItem
        href="/console/saved"
        icon={Hourglass}
        label="Review"
        active={pathname === '/console/saved'}
        badge={hotCount}
      />
      <SidebarItem
        href="/console/projects"
        icon={FolderOpen}
        label="Collections"
        active={pathname?.startsWith('/console/projects') ?? false}
      />

      {/* Bottom section */}
      <div className="mt-auto flex flex-col items-center gap-1">
        <div className="group relative flex items-center justify-center">
          <ThemeToggle />
          <span className="pointer-events-none absolute left-full ml-2 px-2 py-1 rounded bg-popover border border-border text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Theme
          </span>
        </div>

        <SidebarItem
          href="/console/settings"
          icon={Settings}
          label="Settings"
          active={pathname?.startsWith('/console/settings') ?? false}
        />

        {/* User menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="group relative flex items-center justify-center w-10 h-10 rounded-md transition-colors"
            aria-label="User menu"
          >
            <span
              className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-semibold select-none transition-colors ${
                showUserMenu
                  ? 'bg-foreground text-background'
                  : 'bg-muted-foreground/20 text-foreground hover:bg-muted-foreground/30'
              }`}
            >
              {user?.email
                ? user.email.slice(0, 2).toUpperCase()
                : '?'}
            </span>
            <span className="pointer-events-none absolute left-full ml-2 px-2 py-1 rounded bg-popover border border-border text-xs text-foreground whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50 shadow-md">
              Account
            </span>
          </button>

          {showUserMenu && (
            <div className="absolute left-full bottom-0 ml-2 w-52 bg-popover border rounded-lg shadow-lg py-1 z-50">
              <div className="px-4 py-2 border-b border-border">
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
              </div>
              {subscriptionTier === 'free' && (
                <Link
                  href="/pricing"
                  className="block mx-2 my-2 px-4 py-2 text-sm text-center rounded bg-gradient-to-r from-teal-600 to-emerald-500 hover:from-teal-700 hover:to-emerald-600 text-white font-medium transition-all"
                  onClick={() => setShowUserMenu(false)}
                >
                  <Crown className="h-4 w-4 inline mr-2" />
                  Get Pro
                </Link>
              )}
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
      </div>
    </aside>
  );
}
