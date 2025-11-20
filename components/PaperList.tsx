'use client';

import PaperListItem, { Paper } from './PaperListItem';

interface PaperListProps {
  papers: Paper[];
  selectedPaperId: string | null;
  onSelectPaper: (paper: Paper) => void;
  onAddToProject: (paper: Paper) => void;
  onAddToBookmarks?: (paper: Paper) => void;
  onShare: (paper: Paper) => void;
  onOpenTagSelector: (paper: Paper) => void;
  onDelete: (paper: Paper) => void;
  deletingPaper: string | null;
  className?: string;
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
        />
      ))}
    </div>
  );
}
