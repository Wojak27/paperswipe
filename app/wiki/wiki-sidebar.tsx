"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Menu, X, ChevronRight } from "lucide-react";
import { wikiPages, wikiSections, pageSection } from "./wiki-config";

export function WikiSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const navList = (
    <div className="space-y-6">
      {wikiSections.map((section) => (
        <div key={section}>
          <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
            {section}
          </p>
          <ul className="space-y-0.5">
      {wikiPages.filter((page) => pageSection(page) === section).map((page) => {
        const isActive = pathname === `/wiki/${page.slug}`;
        return (
          <li key={page.slug}>
            <Link
              href={`/wiki/${page.slug}`}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? "bg-teal-500/10 text-teal-600 dark:text-teal-400 font-medium"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {isActive && (
                <ChevronRight className="w-3 h-3 flex-shrink-0" />
              )}
              <span className={`flex-1 ${isActive ? "" : "pl-5"}`}>{page.title}</span>
              {page.badge && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-500/10 text-teal-600 dark:text-teal-400 leading-none">
                  {page.badge}
                </span>
              )}
            </Link>
          </li>
        );
      })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Mobile toggle */}
      <button
        className="md:hidden fixed bottom-4 right-4 z-40 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-foreground text-background text-sm font-medium shadow-lg"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
      >
        <Menu className="w-4 h-4" />
        Contents
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="absolute left-0 top-0 bottom-0 w-72 bg-background border-r border-border overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-border flex items-center justify-between">
              <span className="text-sm font-semibold">Documentation</span>
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1 rounded hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3">{navList}</div>
          </div>
        </div>
      )}

      {/* Desktop sidebar — sticky container must NOT have overflow set */}
      <aside className="hidden md:flex flex-col w-60 flex-shrink-0 border-r border-border sticky top-[var(--header-offset)] h-[calc(100vh-var(--header-offset))]">
        <div className="px-4 py-4 border-b border-border flex-shrink-0">
          <p className="text-sm font-semibold">Documentation</p>
        </div>
        <nav className="p-3 flex-1 overflow-y-auto">{navList}</nav>
      </aside>
    </>
  );
}
