'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { FolderPlus, Trash2, ChevronLeft, FlipHorizontal, Bookmark, Share2 } from 'lucide-react';
import { timeAgo, timeRemaining, getTimeRemainingColor } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import BookmarkDialog from './BookmarkDialog';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import PaperPdfViewer from './PaperPdfViewer';
import { useLayoutPreference } from '@/hooks/useLayoutPreference';
import { PDFCacheProvider } from '@/lib/pdfCache';

interface Paper {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  pdf_url: string;
  code_url?: string;
  published_at?: string;
  saved_at: string;
}

interface HotPapersDetailViewProps {
  papers: Paper[];
}

export default function HotPapersDetailView({ papers: initialPapers }: HotPapersDetailViewProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(initialPapers[0] || null);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showMobileDetail, setShowMobileDetail] = useState(false);
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();
  const { layout, swapLayout } = useLayoutPreference();

  const handleAddToProject = (paper: Paper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string) => {
    if (!selectedPaper) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          paper: selectedPaper
        }),
      });

      if (response.ok) {
        // Delete the interaction after successfully adding to project
        const deleteResponse = await fetch(`/api/interactions/${selectedPaper.id}`, {
          method: 'DELETE',
        });

        if (deleteResponse.ok) {
          const data = await deleteResponse.json();
          if (data.quota) {
            setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
          }

          // Remove paper from UI
          setPapers(prev => {
            const updated = prev.filter(p => p.id !== selectedPaper.id);
            // Select the first paper if available
            setSelectedPaper(updated[0] || null);
            return updated;
          });
        }

        showToast({
          message: 'Paper added to project',
          type: 'success',
        });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to add to project',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add to project', type: 'error' });
    }
  };

  const handleDelete = async (paper: Paper) => {
    if (!confirm('Remove this paper from Hot? This cannot be undone.')) {
      return;
    }

    setDeletingPaper(paper.id);

    try {
      const response = await fetch(`/api/interactions/${paper.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        const data = await response.json();

        if (data.quota) {
          setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
        }

        // Remove paper from UI
        setPapers(prev => {
          const updated = prev.filter(p => p.id !== paper.id);
          // If deleted paper was selected, select the first paper
          if (selectedPaper?.id === paper.id) {
            setSelectedPaper(updated[0] || null);
          }
          return updated;
        });

        showToast({
          message: 'Removed from Hot',
          type: 'success',
        });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to remove',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error deleting paper:', error);
      showToast({ message: 'Failed to remove', type: 'error' });
    } finally {
      setDeletingPaper(null);
    }
  };

  const handlePaperClick = (paper: Paper) => {
    setSelectedPaper(paper);
    setShowMobileDetail(true);
  };

  const handleAddToBookmarks = async (paper: Paper) => {
    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          action: 'bookmark'
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.quota) {
          setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
        }

        // Remove paper from Hot list
        setPapers(prev => {
          const updated = prev.filter(p => p.id !== paper.id);
          // If deleted paper was selected, select the first paper
          if (selectedPaper?.id === paper.id) {
            setSelectedPaper(updated[0] || null);
          }
          return updated;
        });

        showToast({
          message: 'Added to Bookmarks',
          type: 'success',
        });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to add to bookmarks',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error adding to bookmarks:', error);
      showToast({ message: 'Failed to add to bookmarks', type: 'error' });
    }
  };

  const handleShare = async (paper: Paper) => {
    const paperUrl = paper.pdf_url || `https://arxiv.org/abs/${paper.id}`;
    const shareText = `${paper.title}\n\n${paperUrl}`;

    try {
      // Try native share API first (mobile/modern browsers)
      if (navigator.share) {
        await navigator.share({
          title: paper.title,
          text: shareText,
          url: paperUrl,
        });
        showToast({
          message: 'Shared successfully',
          type: 'success',
        });
      } else {
        // Fallback to clipboard
        await navigator.clipboard.writeText(shareText);
        showToast({
          message: 'Link copied to clipboard',
          type: 'success',
        });
      }
    } catch (error) {
      // If user cancels share dialog, error is thrown but it's not really an error
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Error sharing paper:', error);
        showToast({ message: 'Failed to share', type: 'error' });
      }
    }
  };

  if (papers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <div className="text-center space-y-2">
          <h3 className="text-2xl font-semibold">🎉 Great job!</h3>
          <p className="text-muted-foreground">
            You've reviewed all your hot papers
          </p>
        </div>
        <Button
          size="lg"
          onClick={() => window.location.href = '/deck'}
        >
          Find more papers
        </Button>
      </div>
    );
  }

  // Mobile view
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    if (showMobileDetail && selectedPaper) {
      return (
        <div className="space-y-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowMobileDetail(false)}
            className="mb-4"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Back to list
          </Button>
          <PDFCacheProvider key={selectedPaper.id}>
            <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} />
          </PDFCacheProvider>
          {selectedPaper && (
            <BookmarkDialog
              open={showBookmarkDialog}
              onClose={() => setShowBookmarkDialog(false)}
              onConfirm={handleProjectConfirm}
              paperTitle={selectedPaper.title}
            />
          )}
        </div>
      );
    }

    return (
      <>
        <div className="space-y-4">
          {papers.map((paper) => (
            <PaperListItem
              key={paper.id}
              paper={paper}
              isSelected={false}
              onClick={() => handlePaperClick(paper)}
              onAddToProject={handleAddToProject}
              onAddToBookmarks={handleAddToBookmarks}
              onShare={handleShare}
              onDelete={handleDelete}
              deletingPaper={deletingPaper}
            />
          ))}
        </div>
        {selectedPaper && (
          <BookmarkDialog
            open={showBookmarkDialog}
            onClose={() => setShowBookmarkDialog(false)}
            onConfirm={handleProjectConfirm}
            paperTitle={selectedPaper.title}
          />
        )}
      </>
    );
  }

  // Desktop view with resizable panels and swap button
  return (
    <>
      <ResizablePanelGroup direction="horizontal" className="sticky top-[120px] min-h-[600px] max-h-[calc(100vh-140px)] rounded-lg border">
        {layout === 'list-left' ? (
          <>
            {/* Left panel - Papers list */}
            <ResizablePanel defaultSize={35} minSize={25} maxSize={50}>
              <div className="h-full overflow-y-auto p-4 space-y-3">
                {papers.map((paper) => (
                  <PaperListItem
                    key={paper.id}
                    paper={paper}
                    isSelected={selectedPaper?.id === paper.id}
                    onClick={() => setSelectedPaper(paper)}
                    onAddToProject={handleAddToProject}
                    onAddToBookmarks={handleAddToBookmarks}
                    onShare={handleShare}
                    onDelete={handleDelete}
                    deletingPaper={deletingPaper}
                  />
                ))}
              </div>
            </ResizablePanel>

            {/* Swap button on resize handle */}
            <ResizableHandle withHandle className="relative group">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                <Button
                  onClick={swapLayout}
                  size="icon"
                  variant="secondary"
                  className="h-8 w-8 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Swap layout"
                >
                  <FlipHorizontal className="h-4 w-4" />
                </Button>
              </div>
            </ResizableHandle>

            {/* Right panel - PDF viewer */}
            <ResizablePanel defaultSize={65} minSize={50}>
              <div className="h-full">
                {selectedPaper ? (
                  <PDFCacheProvider key={selectedPaper.id}>
                    <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} />
                  </PDFCacheProvider>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    Select a paper to view PDF
                  </div>
                )}
              </div>
            </ResizablePanel>
          </>
        ) : (
          <>
            {/* Left panel - PDF viewer */}
            <ResizablePanel defaultSize={65} minSize={50}>
              <div className="h-full">
                {selectedPaper ? (
                  <PDFCacheProvider key={selectedPaper.id}>
                    <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} />
                  </PDFCacheProvider>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    Select a paper to view PDF
                  </div>
                )}
              </div>
            </ResizablePanel>

            {/* Swap button on resize handle */}
            <ResizableHandle withHandle className="relative group">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                <Button
                  onClick={swapLayout}
                  size="icon"
                  variant="secondary"
                  className="h-8 w-8 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  title="Swap layout"
                >
                  <FlipHorizontal className="h-4 w-4" />
                </Button>
              </div>
            </ResizableHandle>

            {/* Right panel - Papers list */}
            <ResizablePanel defaultSize={35} minSize={25} maxSize={50}>
              <div className="h-full overflow-y-auto p-4 space-y-3">
                {papers.map((paper) => (
                  <PaperListItem
                    key={paper.id}
                    paper={paper}
                    isSelected={selectedPaper?.id === paper.id}
                    onClick={() => setSelectedPaper(paper)}
                    onAddToProject={handleAddToProject}
                    onAddToBookmarks={handleAddToBookmarks}
                    onShare={handleShare}
                    onDelete={handleDelete}
                    deletingPaper={deletingPaper}
                  />
                ))}
              </div>
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>

      {selectedPaper && (
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleProjectConfirm}
          paperTitle={selectedPaper.title}
        />
      )}
    </>
  );
}

// Paper list item component
function PaperListItem({
  paper,
  isSelected,
  onClick,
  onAddToProject,
  onAddToBookmarks,
  onShare,
  onDelete,
  deletingPaper,
}: {
  paper: Paper;
  isSelected: boolean;
  onClick: () => void;
  onAddToProject: (paper: Paper) => void;
  onAddToBookmarks: (paper: Paper) => void;
  onShare: (paper: Paper) => void;
  onDelete: (paper: Paper) => void;
  deletingPaper: string | null;
}) {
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

