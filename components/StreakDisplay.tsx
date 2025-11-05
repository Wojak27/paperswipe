'use client';

import { useEffect, useState, useRef } from 'react';
import { Flame } from 'lucide-react';

interface StreakData {
  current: number;
  longest: number;
  total: number;
}

export default function StreakDisplay() {
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [showTooltip, setShowTooltip] = useState(false);
  const hasFetchedStreakRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    if (!hasFetchedStreakRef.current) {
      hasFetchedStreakRef.current = true;
      fetchStreak(controller.signal);
    }

    return () => {
      controller.abort();
    };
  }, []);

  const fetchStreak = async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/streak', { signal });
      if (signal?.aborted) return;
      if (response.ok) {
        const data = await response.json();
        setStreak(data.streak);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Error fetching streak:', error);
    }
  };

  // Update streak from interaction responses
  useEffect(() => {
    const handleStreakUpdate = (event: CustomEvent) => {
      if (event.detail?.streak) {
        setStreak(event.detail.streak);
      }
    };

    window.addEventListener('streak-updated' as any, handleStreakUpdate as any);
    return () => {
      window.removeEventListener('streak-updated' as any, handleStreakUpdate as any);
    };
  }, []);

  if (!streak) return null;

  return (
    <div
      className="relative"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-gradient-to-r from-orange-100 to-red-100 text-orange-700 text-xs font-medium cursor-pointer">
        <Flame className="h-3 w-3" />
        <span>{streak.current} day{streak.current !== 1 ? 's' : ''}</span>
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
