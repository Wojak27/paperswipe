'use client';

import { UserSavedDBPaper } from './HotPapersList';
import PaperListItem from './PaperListItem';

interface PaperListProps {
  papers: UserSavedDBPaper[];
  selectedPaperId: string | null;
  onSelectPaper: (paper: UserSavedDBPaper) => void;
  onAddToProject: (paper: UserSavedDBPaper) => void;
  onAddToBookmarks?: (paper: UserSavedDBPaper) => void;
  onShare: (paper: UserSavedDBPaper) => void;
  onOpenTagSelector: (paper: UserSavedDBPaper) => void;
  onDelete: (paper: UserSavedDBPaper) => void;
  deletingPaper: string | null;
  className?: string;
  /** Hide project/bookmark buttons and time info (for project paper listing) */
  hideProjectActions?: boolean;
  /** Hide time remaining info (for both hot and project views) */
  hideTimeRemaining?: boolean;
}

export default function PaperList({
  papers,
  selectedPaperId,
  onSelectPaper,
  onAddToProject,
  onAddToBookmarks,
  onShare,
  onOpenTagSelector,
  onDelete,
  deletingPaper,
  className = '',
  hideProjectActions = false,
  hideTimeRemaining = false,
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
          onOpenTagSelector={onOpenTagSelector}
          onDelete={onDelete}
          deletingPaper={deletingPaper}
          hideProjectActions={hideProjectActions}
          hideTimeRemaining={hideTimeRemaining}
        />
      ))}
    </div>
  );
}
