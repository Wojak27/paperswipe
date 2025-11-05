'use client';

import { Compass } from 'lucide-react';

interface ExplorationBadgeProps {
  className?: string;
  showLabel?: boolean;
}

/**
 * Badge to indicate a paper is from exploration
 * (i.e., from a category the user hasn't explored much yet)
 */
export default function ExplorationBadge({ className, showLabel = true }: ExplorationBadgeProps) {
  return (
    <div
      className={`
        inline-flex items-center gap-1.5 px-2 py-1 text-xs rounded-md font-medium
        bg-gradient-to-r from-purple-100 to-indigo-100
        text-purple-700 border border-purple-300
        ${className || ''}
      `}
      title="This paper is from a category we think you might be interested in exploring"
    >
      <Compass className="h-3.5 w-3.5" />
      {showLabel && <span>Exploration</span>}
    </div>
  );
}
