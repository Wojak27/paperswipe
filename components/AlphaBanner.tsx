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
    <div className="w-full bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 border-b border-blue-200 dark:border-blue-800 fixed top-0 left-0 right-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 flex items-center gap-3">
            <div className="flex-shrink-0">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                Alpha
              </span>
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              This is an <span className="font-semibold">alpha version</span> of our project.
              Join our community on{' '}
              <a
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 underline underline-offset-2"
              >
                r/PaperSwipe
              </a>
              {' '}to share feedback, request features, and connect with other researchers!
            </p>
          </div>
          <button
            onClick={handleDismiss}
            className="flex-shrink-0 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            aria-label="Dismiss banner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
