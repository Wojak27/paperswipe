'use client';

import { UserSavedDBPaper } from '@/components/saved-papers/HotPapersList';
import PaperListItem from './PaperListItem';
import type { Tag } from '@/hooks/useTags';

interface PaperListProps {
  papers: UserSavedDBPaper[];
  selectedPaperId: string | null;
  onSelectPaper: (paper: UserSavedDBPaper) => void;
  onAddToProject: (paper: UserSavedDBPaper) => void;
  onAddToBookmarks?: (paper: UserSavedDBPaper) => void;
  onShare: (paper: UserSavedDBPaper) => void;
  onDelete: (paper: UserSavedDBPaper) => void;
  deletingPaper: string | null;
  className?: string;
  /** Hide project/bookmark buttons and time info (for project paper listing) */
  hideProjectActions?: boolean;
  /** Hide time remaining info (for both hot and project views) */
  hideTimeRemaining?: boolean;
  /** Map of work_id -> assigned tags */
  workTagMap?: Record<string, Tag[]>;
  /** All available user tags */
  allTags?: Tag[];
  /** Toggle tag assignment on a paper */
  onToggleTag?: (tagId: string, workId: string, assigned: boolean) => void;
  /** IDs of pinned papers (with __show__ tag) */
  pinnedPaperIds?: string[];
  /** Toggle pin for a paper */
  onTogglePin?: (paperId: string) => void;
  /** Reading progress per paper */
  readingProgressMap?: Record<string, { maxPageReached: number; totalPages: number }>;
}

export default function PaperList({
  papers,
  selectedPaperId,
  onSelectPaper,
  onAddToProject,
  onAddToBookmarks,
  onShare,
  onDelete,
  deletingPaper,
  className = '',
  hideProjectActions = false,
  hideTimeRemaining = false,
  workTagMap,
  allTags,
  onToggleTag,
  pinnedPaperIds,
  onTogglePin,
  readingProgressMap,
}: PaperListProps) {
  return (
    <div className={`h-full overflow-y-auto p-4 space-y-3 ${className}`}>
      {papers.map((paper) => (
        <PaperListItem
          key={paper.id}
          paper={paper}
          isSelected={selectedPaperId === paper.id}
          onClick={() => onSelectPaper(paper)}
          onAddToProject={onAddToProject}
          onAddToBookmarks={onAddToBookmarks}
          onShare={onShare}
          onDelete={onDelete}
          deletingPaper={deletingPaper}
          hideProjectActions={hideProjectActions}
          hideTimeRemaining={hideTimeRemaining}
          paperTags={workTagMap?.[paper.id]}
          allTags={allTags}
          onToggleTag={onToggleTag}
          isPinned={pinnedPaperIds?.includes(paper.id)}
          onTogglePin={onTogglePin}
          readingProgress={readingProgressMap?.[paper.id] || null}
        />
      ))}
    </div>
  );
}
