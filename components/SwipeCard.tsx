'use client';

import { useState } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';

interface SwipeCardProps {
  paper: ArxivPaper;
  onDetail: () => void;
}

export default function SwipeCard({ paper, onDetail }: SwipeCardProps) {
  const [expanded, setExpanded] = useState(false);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    } else {
      onDetail();
    }
  };

  const authorsDisplay = paper.authors.slice(0, 3).join(', ') +
    (paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : '');

  return (
    <div
      className="absolute w-full h-full bg-card border border-border rounded-2xl shadow-xl overflow-hidden cursor-pointer"
      onClick={handleCardClick}
    >
      <div className="h-full flex flex-col p-6">
        {/* Title */}
        <h2 className="text-xl font-bold line-clamp-2 mb-3">
          {paper.title}
        </h2>

        {/* Authors */}
        <p className="text-sm text-muted-foreground mb-3">
          {authorsDisplay}
        </p>

        {/* Abstract */}
        <p className={`text-sm text-foreground mb-4 ${expanded ? 'line-clamp-none' : 'line-clamp-5'}`}>
          {paper.abstract}
        </p>

        {/* Categories */}
        <div className="flex flex-wrap gap-2 mb-3">
          {paper.categories.slice(0, 4).map(cat => (
            <span
              key={cat}
              className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Published date */}
        <p className="text-xs text-muted-foreground mt-auto">
          Published {timeAgo(paper.published_at)}
        </p>

        {/* Hint */}
        {!expanded && (
          <p className="text-xs text-primary mt-2 text-center">
            Tap to expand, swipe to decide
          </p>
        )}
      </div>
    </div>
  );
}
