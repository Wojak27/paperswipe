'use client';

import { useRef, useCallback, useEffect, forwardRef, useImperativeHandle } from 'react';
import SwipeCard from './SwipeCard';
import { DBPaper } from '@/lib/papers';
import { hapticFeedback } from '@/lib/haptics';

interface VerticalReelProps {
  papers: DBPaper[];
  currentIndex: number;
  onIndexChange: (newIndex: number) => void;
  onDetail: (paper: DBPaper) => void;
  autoLoadPdf: boolean;
}

export interface VerticalReelRef {
  skipToNext: () => void;
  goToPrev: () => void;
}

const VerticalReel = forwardRef<VerticalReelRef, VerticalReelProps>(({
  papers,
  currentIndex,
  onIndexChange,
  onDetail,
  autoLoadPdf,
}, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const isScrollingProgrammatically = useRef(false);
  const lastReportedIndex = useRef(currentIndex);

  // Sync scroll position when currentIndex changes externally (e.g. from button press)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const cardHeight = el.clientHeight;
    const targetTop = currentIndex * cardHeight;
    const currentTop = el.scrollTop;

    // Only scroll if we're not already at the target position
    if (Math.abs(currentTop - targetTop) > 2) {
      isScrollingProgrammatically.current = true;
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
      // Reset programmatic flag after animation
      setTimeout(() => {
        isScrollingProgrammatically.current = false;
      }, 500);
    }

    lastReportedIndex.current = currentIndex;
  }, [currentIndex]);

  // Handle scroll settle to detect which card is in view
  const handleScroll = useCallback(() => {
    if (isScrollingProgrammatically.current) return;

    clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      const el = containerRef.current;
      if (!el) return;

      const cardHeight = el.clientHeight;
      if (cardHeight === 0) return;

      const newIndex = Math.round(el.scrollTop / cardHeight);
      const clampedIndex = Math.max(0, Math.min(newIndex, papers.length - 1));

      if (clampedIndex !== lastReportedIndex.current) {
        hapticFeedback('light');
        lastReportedIndex.current = clampedIndex;
        onIndexChange(clampedIndex);
      }
    }, 80);
  }, [papers.length, onIndexChange]);

  // Also listen for scrollend event for more reliable detection
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleScrollEnd = () => {
      if (isScrollingProgrammatically.current) return;

      const cardHeight = el.clientHeight;
      if (cardHeight === 0) return;

      const newIndex = Math.round(el.scrollTop / cardHeight);
      const clampedIndex = Math.max(0, Math.min(newIndex, papers.length - 1));

      if (clampedIndex !== lastReportedIndex.current) {
        hapticFeedback('light');
        lastReportedIndex.current = clampedIndex;
        onIndexChange(clampedIndex);
      }
    };

    el.addEventListener('scrollend', handleScrollEnd);
    return () => el.removeEventListener('scrollend', handleScrollEnd);
  }, [papers.length, onIndexChange]);

  // Expose imperative methods for button/keyboard triggers
  useImperativeHandle(ref, () => ({
    skipToNext: () => {
      const el = containerRef.current;
      if (!el) return;
      if (currentIndex >= papers.length - 1) return;

      hapticFeedback('light');
      isScrollingProgrammatically.current = true;
      const cardHeight = el.clientHeight;
      el.scrollTo({
        top: (currentIndex + 1) * cardHeight,
        behavior: 'smooth',
      });
      setTimeout(() => {
        isScrollingProgrammatically.current = false;
      }, 500);
    },
    goToPrev: () => {
      const el = containerRef.current;
      if (!el) return;
      if (currentIndex <= 0) return;

      hapticFeedback('light');
      isScrollingProgrammatically.current = true;
      const cardHeight = el.clientHeight;
      el.scrollTo({
        top: (currentIndex - 1) * cardHeight,
        behavior: 'smooth',
      });
      setTimeout(() => {
        isScrollingProgrammatically.current = false;
      }, 500);
    },
  }), [currentIndex, papers.length]);

  // Render window: only current ± 1 cards get full content, rest are empty placeholders
  const renderCard = (index: number) => {
    const isNearby = Math.abs(index - currentIndex) <= 1;

    return (
      <div
        key={papers[index]?.id || index}
        className="reel-card"
        style={{ height: '100%', flexShrink: 0 }}
      >
        {isNearby && papers[index] ? (
          <SwipeCard
            paper={papers[index]}
            onDetail={() => onDetail(papers[index])}
            loadPdf={Math.abs(index - currentIndex) <= 1 && autoLoadPdf}
            reelMode
          />
        ) : (
          <div className="h-full w-full bg-card" />
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className="reel-container h-full w-full"
      onScroll={handleScroll}
    >
      {papers.map((_, index) => renderCard(index))}
    </div>
  );
});

VerticalReel.displayName = 'VerticalReel';

export default VerticalReel;
