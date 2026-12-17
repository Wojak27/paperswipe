'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';

export default function AlphaBanner() {
  const [isVisible, setIsVisible] = useState(false); // Start as hidden until we check localStorage
  const pathname = usePathname();

  useEffect(() => {
    // Check if user has dismissed the banner before
    const isDismissed = localStorage.getItem('alphaBannerDismissed');
    if (!isDismissed) {
      setIsVisible(true);
    }
  }, []);

  useEffect(() => {
    // Update CSS variables for header position and offset
    if (isVisible) {
      document.documentElement.style.setProperty('--header-offset', '104px'); // 56px header + 48px banner
      document.documentElement.style.setProperty('--header-top', '48px'); // Banner height
    } else {
      document.documentElement.style.setProperty('--header-offset', '56px'); // just header
      document.documentElement.style.setProperty('--header-top', '0px'); // No banner
    }
  }, [isVisible]);

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem('alphaBannerDismissed', 'true');
  };

  // Hide on admin routes
  if (!isVisible || pathname?.startsWith('/admin')) return null;

  return (
    <div className={`${pathname === "/" ? "" : "fixed inset-x-0 top-0 z-50"} border-b bg-[#e6eee9] text-[#184f47] dark:bg-[#152723] dark:text-teal-100`}>
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex min-h-[47px] items-center justify-between gap-2">
          <p className="text-xs sm:text-sm">
            <span className="mr-3 font-mono uppercase tracking-wide">Beta</span>
            <a href="https://www.reddit.com/r/PaperSwipe/" target="_blank" rel="noopener noreferrer"
              className="underline underline-offset-2">Share feedback on r/PaperSwipe ↗</a>
          </p>
          <button
            onClick={handleDismiss}
            className="shrink-0 p-2 hover:opacity-70"
            aria-label="Dismiss banner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
