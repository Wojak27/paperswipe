'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { hapticFeedback } from '@/lib/haptics';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
  className?: string;
  /** Pull distance in px to trigger refresh */
  threshold?: number;
  /** Whether pull-to-refresh is enabled */
  enabled?: boolean;
}

export default function PullToRefresh({
  onRefresh,
  children,
  className = '',
  threshold = 80,
  enabled = true,
}: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [triggered, setTriggered] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef(0);
  const isPullingRef = useRef(false);

  const handleTouchStart = useCallback(
    (e: TouchEvent) => {
      if (!enabled || isRefreshing) return;

      // Only activate when scrolled to top
      const scrollTop = containerRef.current?.scrollTop ?? window.scrollY;
      if (scrollTop > 0) return;

      startYRef.current = e.touches[0].clientY;
      isPullingRef.current = true;
    },
    [enabled, isRefreshing]
  );

  const handleTouchMove = useCallback(
    (e: TouchEvent) => {
      if (!isPullingRef.current || isRefreshing) return;

      const currentY = e.touches[0].clientY;
      const diff = currentY - startYRef.current;

      if (diff < 0) {
        // Scrolling up, not pulling
        setPullDistance(0);
        return;
      }

      // Apply resistance — pull moves slower the further you go
      const distance = Math.min(diff * 0.5, threshold * 1.5);
      setPullDistance(distance);

      if (distance >= threshold && !triggered) {
        setTriggered(true);
        hapticFeedback('light');
      } else if (distance < threshold && triggered) {
        setTriggered(false);
      }

      // Prevent default scroll when pulling down
      if (distance > 0) {
        e.preventDefault();
      }
    },
    [isRefreshing, threshold, triggered]
  );

  const handleTouchEnd = useCallback(async () => {
    if (!isPullingRef.current) return;
    isPullingRef.current = false;

    if (pullDistance >= threshold && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(threshold * 0.6); // Hold at a smaller distance during refresh
      hapticFeedback('medium');

      try {
        await onRefresh();
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
        setTriggered(false);
      }
    } else {
      setPullDistance(0);
      setTriggered(false);
    }
  }, [pullDistance, threshold, isRefreshing, onRefresh]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd);

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [enabled, handleTouchStart, handleTouchMove, handleTouchEnd]);

  const progress = Math.min(pullDistance / threshold, 1);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Pull indicator */}
      <div
        className="absolute left-0 right-0 flex items-center justify-center overflow-hidden z-10 pointer-events-none"
        style={{
          height: pullDistance > 0 || isRefreshing ? `${Math.max(pullDistance, isRefreshing ? threshold * 0.6 : 0)}px` : 0,
          transition: isPullingRef.current ? 'none' : 'height 0.3s ease-out',
        }}
      >
        <div
          className="flex items-center justify-center"
          style={{
            opacity: progress,
            transform: `rotate(${progress * 360}deg)`,
            transition: isPullingRef.current ? 'none' : 'all 0.3s ease-out',
          }}
        >
          <Loader2
            className={`h-6 w-6 text-muted-foreground ${isRefreshing ? 'animate-spin' : ''}`}
          />
        </div>
      </div>

      {/* Content with pull offset */}
      <div
        className="flex-1 min-h-0 flex flex-col"
        style={{
          transform: `translateY(${pullDistance > 0 || isRefreshing ? Math.max(pullDistance, isRefreshing ? threshold * 0.6 : 0) : 0}px)`,
          transition: isPullingRef.current ? 'none' : 'transform 0.3s ease-out',
        }}
      >
        {children}
      </div>
    </div>
  );
}
