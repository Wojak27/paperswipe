'use client';

import { useState, useRef, forwardRef, useImperativeHandle } from 'react';
import { hapticFeedback } from '@/lib/haptics';

interface SimpleSwipeCardProps {
  children: React.ReactNode;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onCardRemoved?: () => void;
  scrollLocked?: boolean;
}

export interface SimpleSwipeCardRef {
  swipeLeft: () => void;
  swipeRight: () => void;
}

const SimpleSwipeCard = forwardRef<SimpleSwipeCardRef, SimpleSwipeCardProps>(({
  children,
  onSwipeLeft,
  onSwipeRight,
  onCardRemoved,
}, ref) => {
  // Keep currentX for button-triggered animations only
  const [currentX, setCurrentX] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);

  const rotation = currentX / 20;
  const opacity = 1 - Math.abs(currentX) / 500;

  // Expose programmatic swipe methods for button triggers
  useImperativeHandle(ref, () => ({
    swipeLeft: () => {
      hapticFeedback('light');
      setCurrentX(-1000);
      setTimeout(() => {
        onSwipeLeft?.();
        onCardRemoved?.();
      }, 300);
    },
    swipeRight: () => {
      hapticFeedback('light');
      setCurrentX(1000);
      setTimeout(() => {
        onSwipeRight?.();
        onCardRemoved?.();
      }, 300);
    },
  }));

  return (
    <div
      ref={cardRef}
      style={{
        transform: `translateX(${currentX}px) rotate(${rotation}deg)`,
        opacity,
        transition: 'all 0.3s ease-out',
        cursor: 'default',
        touchAction: 'pan-y',
      }}
      className="relative w-full h-full"
    >
      {children}
    </div>
  );
});

SimpleSwipeCard.displayName = 'SimpleSwipeCard';

export default SimpleSwipeCard;
