'use client';

import { TrendingUp, Sparkles } from 'lucide-react';

interface RisingBadgeProps {
  growthRate: number;
  thisWeekCount: number;
  prevWeekCount: number;
  size?: 'sm' | 'md';
}

export default function RisingBadge({
  growthRate,
  thisWeekCount,
  prevWeekCount,
  size = 'md',
}: RisingBadgeProps) {
  const isNew = prevWeekCount === 0 && thisWeekCount > 0;
  const percentageChange = Math.round(growthRate * 100);

  if (isNew) {
    return (
      <span
        className={`
          inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium
          bg-gradient-to-r from-teal-600 to-emerald-500 text-white
          ${size === 'sm' ? 'text-xs' : 'text-sm'}
        `}
      >
        <Sparkles className={size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} />
        New
      </span>
    );
  }

  const isPositive = growthRate > 0;
  const bgColor = isPositive
    ? 'bg-green-100 dark:bg-green-900/30'
    : 'bg-red-100 dark:bg-red-900/30';
  const textColor = isPositive
    ? 'text-green-700 dark:text-green-400'
    : 'text-red-700 dark:text-red-400';

  return (
    <span
      className={`
        inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium
        ${bgColor} ${textColor}
        ${size === 'sm' ? 'text-xs' : 'text-sm'}
      `}
    >
      <TrendingUp
        className={`
          ${size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'}
          ${!isPositive ? 'rotate-180' : ''}
        `}
      />
      {isPositive ? '+' : ''}
      {percentageChange}%
    </span>
  );
}
