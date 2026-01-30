'use client';

import { Button } from './ui/button';
import { FolderPlus, Trash2, Bookmark, Share2, Quote } from 'lucide-react';
import { timeAgo, timeRemaining, getTimeRemainingColor } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import { UserSavedDBPaper } from './HotPapersList';

interface PaperListItemProps {
  paper: UserSavedDBPaper;
  isSelected: boolean;
  onClick: () => void;
  onAddToProject: (paper: UserSavedDBPaper) => void;
  onAddToBookmarks?: (paper: UserSavedDBPaper) => void;
  onShare: (paper: UserSavedDBPaper) => void;
  onDelete: (paper: UserSavedDBPaper) => void;
  deletingPaper: string | null;
  /** Hide project/bookmark buttons and time info (for project paper listing) */
  hideProjectActions?: boolean;
  /** Hide time remaining info (for both hot and project views) */
  hideTimeRemaining?: boolean;
}

export default function PaperListItem({
  paper,
  isSelected,
  onClick,
  onAddToProject,
  onAddToBookmarks,
  onShare,
  onDelete,
  deletingPaper,
  hideProjectActions = false,
  hideTimeRemaining = false,
}: PaperListItemProps) {
  const badges = generateBadges(paper);

  return (
    <div
      className={`border rounded-lg p-3 space-y-2 transition-colors ${
        isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-accent'
      }`}
    >
      <div onClick={onClick} className="cursor-pointer">
        <h3 className="font-semibold text-sm line-clamp-2">{paper.title}</h3>
        <p className="text-xs text-muted-foreground">
          {(paper.authorships || [])
            .map((authorship) => authorship?.author?.display_name)
            .filter(Boolean)
            .slice(0, 2)
            .join(', ')}
          {(paper.authorships?.length || 0) > 2 && ` +${paper.authorships.length - 2}`}
        </p>

        {/* Year, citations, venue */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {paper.publication_year && (
            <span>{paper.publication_year}</span>
          )}
          {paper.cited_by_count > 0 && (
            <span className="flex items-center gap-0.5">
              <Quote className="h-3 w-3" />
              {paper.cited_by_count >= 1000
                ? `${(paper.cited_by_count / 1000).toFixed(1).replace(/\.0$/, '')}k`
                : paper.cited_by_count}
            </span>
          )}
        </div>
        {(() => {
          // Check all locations for a venue/source name
          const loc = paper.primary_location || paper.locations?.[0];
          const venue = loc?.source?.display_name || loc?.raw_source_name;
          if (!venue) return null;
          const lower = venue.toLowerCase();
          let colorClasses = 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
          if (lower.includes('arxiv')) colorClasses = 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';
          else if (lower.includes('biorxiv')) colorClasses = 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300';
          else if (lower.includes('medrxiv')) colorClasses = 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
          else if (lower.includes('nature')) colorClasses = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
          else if (lower.includes('science')) colorClasses = 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300';
          else if (lower.includes('ieee') || lower.includes('cvpr') || lower.includes('iccv') || lower.includes('eccv') || lower.includes('icml') || lower.includes('neurips') || lower.includes('nips') || lower.includes('iclr') || lower.includes('aaai') || lower.includes('acl')) colorClasses = 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
          else if (lower.includes('plos')) colorClasses = 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300';
          else if (lower.includes('cell')) colorClasses = 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300';
          else if (lower.includes('lancet') || lower.includes('bmj') || lower.includes('jama')) colorClasses = 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300';
          return (
            <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium truncate max-w-full ${colorClasses}`}>
              {venue}
            </span>
          );
        })()}

        {/* Badges */}
        {badges.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {badges.map((badge, idx) => (
              <span key={idx} className={getBadgeClasses(badge.variant) + ' text-xs'}>
                {badge.text}
              </span>
            ))}
          </div>
        )}

        {/* Time remaining - only show if saved_at exists and not hidden */}
        {paper.saved_at && !hideTimeRemaining && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Saved {timeAgo(paper.saved_at)}</span>
            <span>•</span>
            <span className={getTimeRemainingColor(paper.saved_at)}>
              {timeRemaining(paper.saved_at)}
            </span>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
        {!hideProjectActions && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onAddToProject(paper)}
            className="h-7 px-2 gap-1"
            title="Add to Project"
          >
            <FolderPlus className="h-3 w-3" />
            <span className="text-xs">Project</span>
          </Button>
        )}
        {!hideProjectActions && onAddToBookmarks && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onAddToBookmarks(paper)}
            className="h-7 px-2 gap-1"
            title="Add to Bookmarks"
          >
            <Bookmark className="h-3 w-3" />
            <span className="text-xs">Bookmark</span>
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => onShare(paper)}
          className="h-7 px-2 gap-1"
          title="Share"
        >
          <Share2 className="h-3 w-3" />
          <span className="text-xs">Share</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onDelete(paper)}
          disabled={deletingPaper === paper.id}
          className="h-7 px-2 gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
          title="Delete"
        >
          <Trash2 className="h-3 w-3" />
          <span className="text-xs">Delete</span>
        </Button>
      </div>
    </div>
  );
}
