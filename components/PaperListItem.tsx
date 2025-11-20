'use client';

import { Button } from './ui/button';
import { FolderPlus, Trash2, Bookmark, Share2, Tag as TagIcon } from 'lucide-react';
import { timeAgo, timeRemaining, getTimeRemainingColor } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import { TagList } from './TagChip';
import { UserTag } from '@/lib/types/tags';

export interface Paper {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  pdf_url: string;
  code_url?: string;
  published_at?: string;
  saved_at: string;
  tags?: UserTag[];
}

interface PaperListItemProps {
  paper: Paper;
  isSelected: boolean;
  onClick: () => void;
  onAddToProject: (paper: Paper) => void;
  onAddToBookmarks?: (paper: Paper) => void;
  onShare: (paper: Paper) => void;
  onOpenTagSelector: (paper: Paper) => void;
  onDelete: (paper: Paper) => void;
  deletingPaper: string | null;
}

export default function PaperListItem({
  paper,
  isSelected,
  onClick,
  onAddToProject,
  onAddToBookmarks,
  onShare,
  onOpenTagSelector,
  onDelete,
  deletingPaper,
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
          {paper.authors.slice(0, 2).join(', ')}
          {paper.authors.length > 2 && ` +${paper.authors.length - 2}`}
        </p>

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

        {/* Tags */}
        {paper.tags && paper.tags.length > 0 && (
          <TagList tags={paper.tags} size="sm" maxTags={3} />
        )}

        {/* Time remaining */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Saved {timeAgo(paper.saved_at)}</span>
          <span>•</span>
          <span className={getTimeRemainingColor(paper.saved_at)}>
            {timeRemaining(paper.saved_at)}
          </span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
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
        {onAddToBookmarks && (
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
          variant="outline"
          onClick={() => onOpenTagSelector(paper)}
          className="h-7 px-2 gap-1"
          title="Manage Tags"
        >
          <TagIcon className="h-3 w-3" />
          <span className="text-xs">Tags</span>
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
