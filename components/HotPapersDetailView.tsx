'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { FlipHorizontal, Menu } from 'lucide-react';
import BookmarkDialog from './BookmarkDialog';
import TagSelector from './TagSelector';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import PaperPdfViewer from './PaperPdfViewer';
import { useLayoutPreference } from '@/hooks/useLayoutPreference';
import { PDFCacheProvider } from '@/lib/pdfCache';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Sheet, SheetContent } from './ui/sheet';
import PaperList from './PaperList';
import { Paper } from './PaperListItem';
import { UserTag } from '@/lib/types/tags';

interface HotPapersDetailViewProps {
  papers: Paper[];
}

export default function HotPapersDetailView({ papers: initialPapers }: HotPapersDetailViewProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(initialPapers[0] || null);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [selectedPaperForTags, setSelectedPaperForTags] = useState<Paper | null>(null);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const { showToast} = useToast();
  const { setQuota } = useQuotaStore();
  const { layout, swapLayout } = useLayoutPreference();
  const isMobile = useMediaQuery('(max-width: 768px)');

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
    setShowMobilePaperList(false);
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

  const handleOpenTagSelector = (paper: Paper) => {
    setSelectedPaperForTags(paper);
    setShowTagSelector(true);
  };

  const handleTagsSaved = (updatedTags: UserTag[]) => {
    if (!selectedPaperForTags) return;

    // Update the papers array
    setPapers(prev =>
      prev.map(p =>
        p.id === selectedPaperForTags.id
          ? { ...p, tags: updatedTags }
          : p
      )
    );

    // Also update selectedPaper if it's the same paper
    if (selectedPaper?.id === selectedPaperForTags.id) {
      setSelectedPaper(prev => prev ? { ...prev, tags: updatedTags } : null);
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

  // Mobile view with Sheet for paper list
  if (isMobile) {
    return (
      <>
        {/* PDF Viewer - Full screen */}
        <div className="relative h-[calc(100vh-120px)]">
          {selectedPaper ? (
            <PDFCacheProvider key={selectedPaper.id}>
              <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} />
            </PDFCacheProvider>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Select a paper to view PDF
            </div>
          )}

          {/* Floating "Papers" button */}
          <Button
            onClick={() => setShowMobilePaperList(true)}
            className="fixed top-20 left-4 z-40 shadow-lg"
            size="sm"
          >
            <Menu className="h-4 w-4 mr-2" />
            Papers ({papers.length})
          </Button>
        </div>

        {/* Sheet with paper list */}
        <Sheet open={showMobilePaperList} onOpenChange={setShowMobilePaperList}>
          <SheetContent side="left" className="w-[85vw] p-0">
            <PaperList
              papers={papers}
              selectedPaperId={selectedPaper?.id || null}
              onSelectPaper={(paper) => {
                setSelectedPaper(paper);
                setShowMobilePaperList(false);
              }}
              onAddToProject={handleAddToProject}
              onAddToBookmarks={handleAddToBookmarks}
              onShare={handleShare}
              onOpenTagSelector={handleOpenTagSelector}
              onDelete={handleDelete}
              deletingPaper={deletingPaper}
            />
          </SheetContent>
        </Sheet>

        {/* Dialogs */}
        {selectedPaper && (
          <BookmarkDialog
            open={showBookmarkDialog}
            onClose={() => setShowBookmarkDialog(false)}
            onConfirm={handleProjectConfirm}
            paperTitle={selectedPaper.title}
          />
        )}

        {selectedPaperForTags && (
          <TagSelector
            open={showTagSelector}
            onClose={() => {
              setShowTagSelector(false);
              setSelectedPaperForTags(null);
            }}
            onTagsSaved={handleTagsSaved}
            paperId={selectedPaperForTags.id}
            paperTitle={selectedPaperForTags.title}
          />
        )}
      </>
    );
  }

  // Desktop view with resizable panels and swap button
  return (
    <>
      <ResizablePanelGroup direction="horizontal" className="hidden md:flex sticky top-[120px] min-h-[600px] max-h-[calc(100vh-140px)] rounded-lg border">
        {layout === 'list-left' ? (
          <>
            {/* Left panel - Papers list */}
            <ResizablePanel defaultSize={35} minSize={25} maxSize={50}>
              <PaperList
                papers={papers}
                selectedPaperId={selectedPaper?.id || null}
                onSelectPaper={setSelectedPaper}
                onAddToProject={handleAddToProject}
                onAddToBookmarks={handleAddToBookmarks}
                onShare={handleShare}
                onOpenTagSelector={handleOpenTagSelector}
                onDelete={handleDelete}
                deletingPaper={deletingPaper}
              />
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
              <PaperList
                papers={papers}
                selectedPaperId={selectedPaper?.id || null}
                onSelectPaper={setSelectedPaper}
                onAddToProject={handleAddToProject}
                onAddToBookmarks={handleAddToBookmarks}
                onShare={handleShare}
                onOpenTagSelector={handleOpenTagSelector}
                onDelete={handleDelete}
                deletingPaper={deletingPaper}
              />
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

      {selectedPaperForTags && (
        <TagSelector
          open={showTagSelector}
          onClose={() => {
            setShowTagSelector(false);
            setSelectedPaperForTags(null);
          }}
          onTagsSaved={handleTagsSaved}
          paperId={selectedPaperForTags.id}
          paperTitle={selectedPaperForTags.title}
        />
      )}
    </>
  );
}
