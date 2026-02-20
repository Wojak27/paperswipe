'use client';

import { useEffect, useState } from 'react';
import { Hourglass, Sparkles } from 'lucide-react';
import { isDebugMode } from '@/lib/debug';

interface StreakData {
  current: number;
  longest: number;
  total: number;
}

// Module-level cache shared across all StreakDisplay instances
let streakFetchPromise: Promise<StreakData | null> | null = null;
let cachedStreak: StreakData | null = null;

function fetchStreakOnce(): Promise<StreakData | null> {
  if (cachedStreak) return Promise.resolve(cachedStreak);
  if (!streakFetchPromise) {
    streakFetchPromise = fetch('/api/streak')
      .then(res => {
        if (!res.ok) return null;
        return res.json().then(data => {
          cachedStreak = data.streak;
          return cachedStreak;
        });
      })
      .catch(() => null)
      .finally(() => { streakFetchPromise = null; });
  }
  return streakFetchPromise;
}

export default function StreakDisplay() {
  const [streak, setStreak] = useState<StreakData | null>(cachedStreak);
  const [showTooltip, setShowTooltip] = useState(false);
  const [debugMode, setDebugMode] = useState(false);

  // Check debug mode on mount and when storage changes
  useEffect(() => {
    const checkDebugMode = () => setDebugMode(isDebugMode());
    checkDebugMode();

    // Listen for storage changes (in case debug mode is toggled elsewhere)
    window.addEventListener('storage', checkDebugMode);
    return () => window.removeEventListener('storage', checkDebugMode);
  }, []);

  useEffect(() => {
    let ignore = false;
    fetchStreakOnce().then(data => {
      if (!ignore && data) setStreak(data);
    });
    return () => { ignore = true; };
  }, []);

  // Update streak from interaction responses
  useEffect(() => {
    const handleStreakUpdate = (event: CustomEvent) => {
      if (event.detail?.streak) {
        cachedStreak = event.detail.streak;
        setStreak(event.detail.streak);
      }
    };

    window.addEventListener('streak-updated' as any, handleStreakUpdate as any);
    return () => {
      window.removeEventListener('streak-updated' as any, handleStreakUpdate as any);
    };
  }, []);

  if (!streak) return null;

  const handleDebugConfetti = () => {
    // Call the global confetti function from Deck component
    if ((window as any).triggerStreakConfetti) {
      (window as any).triggerStreakConfetti();
    }
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-gradient-to-r from-slate-100 to-slate-200 text-slate-700 text-xs font-medium cursor-pointer">
          <Hourglass className="h-3 w-3" />
          <span>{streak.current}</span>
        </div>

        {debugMode && (
          <button
            onClick={handleDebugConfetti}
            className="px-2 py-1 rounded-full bg-purple-100 text-purple-700 text-xs font-medium hover:bg-purple-200 transition-colors flex items-center gap-1"
            title="Test confetti effect"
          >
            <Sparkles className="h-3 w-3" />
            <span>Test</span>
          </button>
        )}
      </div>

      {showTooltip && (
        <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-popover text-popover-foreground p-3 rounded-lg shadow-lg border z-50 whitespace-nowrap">
          <div className="text-xs space-y-1">
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Current:</span>
              <span className="font-medium">{streak.current} days</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Longest:</span>
              <span className="font-medium">{streak.longest} days</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground">Total swipes:</span>
              <span className="font-medium">{streak.total}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
