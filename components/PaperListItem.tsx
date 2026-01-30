'use client';

import { Button } from './ui/button';
import { FolderPlus, Trash2, Bookmark, Share2 } from 'lucide-react';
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
            <span>
              {paper.cited_by_count >= 1000
                ? `${(paper.cited_by_count / 1000).toFixed(1).replace(/\.0$/, '')}k`
                : paper.cited_by_count} cited
            </span>
          )}
          {(() => {
            const venue = paper.primary_location?.source?.display_name
              || paper.locations?.find((loc: any) => loc.source?.display_name)?.source?.display_name;
            if (!venue) return null;
            return <span className="truncate max-w-[180px]">{venue}</span>;
          })()}
        </div>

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
