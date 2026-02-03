'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import { Trophy, Settings, FileText, Shield, BookOpen } from 'lucide-react';

/**
 * Footer component that shows navigation links for authenticated users.
 * Only renders for logged-in users (leaderboard moves from header to footer).
 */
export default function Footer() {
  const { isAuthenticated } = useAuthStore();
  const pathname = usePathname();

  // Only show footer for authenticated users
  if (!isAuthenticated) {
    return null;
  }

  // Don't show footer on landing page or admin routes
  if (pathname === '/' || pathname?.startsWith('/admin')) {
    return null;
  }

  const links = [
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { href: '/blog', label: 'Research Toolkit', icon: BookOpen },
    { href: '/me/settings', label: 'Settings', icon: Settings },
    { href: '/privacy', label: 'Privacy', icon: Shield },
    { href: '/terms', label: 'Terms', icon: FileText },
  ];

  return (
    <footer className="border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-screen-xl mx-auto px-4 py-4">
        <nav className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          {links.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`
                  flex items-center gap-1.5 text-sm transition-colors
                  ${
                    isActive
                      ? 'text-primary font-medium'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                `}
              >
                <Icon className="w-4 h-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} PaperSwipe
        </div>
      </div>
    </footer>
  );
}
