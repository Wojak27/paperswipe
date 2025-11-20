'use client';

import { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';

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
  scrollLocked = false,
}, ref) => {
  const [startX, setStartX] = useState(0);
  const [currentX, setCurrentX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Check if mobile on mount
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024); // lg breakpoint
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleStart = (clientX: number) => {
    if (scrollLocked || isMobile) return; // Don't allow swiping when locked or on mobile
    setStartX(clientX);
    setCurrentX(0);
    setIsDragging(true);
  };

  const handleMove = (clientX: number) => {
    if (!isDragging || scrollLocked || isMobile) return; // Don't move when locked or on mobile
    setCurrentX(clientX - startX);
  };

  const handleEnd = () => {
    if (!isDragging || scrollLocked || isMobile) return; // Don't end when locked or on mobile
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
        cursor: (scrollLocked || isMobile) ? 'default' : (isDragging ? 'grabbing' : 'grab'),
        touchAction: (scrollLocked || isMobile) ? 'pan-y' : 'none', // Allow vertical scroll when locked or on mobile
      }}
      className="select-none relative w-full h-full"
    >
      {children}
    </div>
  );
});

SimpleSwipeCard.displayName = 'SimpleSwipeCard';

export default SimpleSwipeCard;
