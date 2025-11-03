'use client';

import { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

interface SimpleSwipeCardProps {
  children: React.ReactNode;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onCardRemoved?: () => void;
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
  const [startX, setStartX] = useState(0);
  const [currentX, setCurrentX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const handleStart = (clientX: number) => {
    setStartX(clientX);
    setCurrentX(0);
    setIsDragging(true);
  };

  const handleMove = (clientX: number) => {
    if (!isDragging) return;
    setCurrentX(clientX - startX);
  };

  const handleEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);

    const threshold = 100;
    if (currentX > threshold) {
      // Swipe right
      setCurrentX(1000);
      setTimeout(() => {
        onSwipeRight?.();
        onCardRemoved?.();
      }, 300);
    } else if (currentX < -threshold) {
      // Swipe left
      setCurrentX(-1000);
      setTimeout(() => {
        onSwipeLeft?.();
        onCardRemoved?.();
      }, 300);
    } else {
      // Return to center
      setCurrentX(0);
    }
  };

  const rotation = currentX / 20;
  const opacity = 1 - Math.abs(currentX) / 500;

  // Expose programmatic swipe methods
  useImperativeHandle(ref, () => ({
    swipeLeft: () => {
      setCurrentX(-1000);
      setTimeout(() => {
        onSwipeLeft?.();
        onCardRemoved?.();
      }, 300);
    },
    swipeRight: () => {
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
      onMouseDown={(e) => handleStart(e.clientX)}
      onMouseMove={(e) => handleMove(e.clientX)}
      onMouseUp={handleEnd}
      onMouseLeave={() => isDragging && handleEnd()}
      onTouchStart={(e) => handleStart(e.touches[0].clientX)}
      onTouchMove={(e) => handleMove(e.touches[0].clientX)}
      onTouchEnd={handleEnd}
      style={{
        transform: `translateX(${currentX}px) rotate(${rotation}deg)`,
        opacity,
        transition: isDragging ? 'none' : 'all 0.3s ease-out',
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
      className="select-none relative w-full h-full"
    >
      {children}
    </div>
  );
});

SimpleSwipeCard.displayName = 'SimpleSwipeCard';

export default SimpleSwipeCard;
