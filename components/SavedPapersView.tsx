'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import BookmarkDialog from './BookmarkDialog';
import TagSelector from './TagSelector';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';
import PaperPdfViewer from './PaperPdfViewer';
import { useLayoutPreference } from '@/hooks/useLayoutPreference';
import { PDFCacheProvider } from '@/lib/pdfCache';
import PaperList from './PaperList';
import { UserTag } from '@/lib/types/tags';
import SwappableResizableLayout from './SwappableResizableLayout';
import { UserSavedDBPaper } from './HotPapersList';
import ConfirmDeleteDialog from './ConfirmDeleteDialog';

interface SavedPapersViewProps {
  papers: UserSavedDBPaper[];
  type: 'hot' | 'bookmark';
}

export default function SavedPapersView({ papers: initialPapers, type }: SavedPapersViewProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [selectedPaper, setSelectedPaper] = useState<UserSavedDBPaper | null>(initialPapers[0] || null);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [selectedPaperForTags, setSelectedPaperForTags] = useState<UserSavedDBPaper | null>(null);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState<UserSavedDBPaper | null>(null);
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();
  const { layout, swapLayout } = useLayoutPreference();

  const handleAddToProject = (paper: UserSavedDBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper || !projectId) return;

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

  const handleDelete = (paper: UserSavedDBPaper) => {
    setPaperToDelete(paper);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!paperToDelete) return;

    setDeletingPaper(paperToDelete.id);

    try {
      const response = await fetch(`/api/interactions/${paperToDelete.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        const data = await response.json();

        if (data.quota) {
          setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
        }

        // Remove paper from UI
        setPapers(prev => {
          const updated = prev.filter(p => p.id !== paperToDelete.id);
          // If deleted paper was selected, select the first paper
          if (selectedPaper?.id === paperToDelete.id) {
            setSelectedPaper(updated[0] || null);
          }
          return updated;
        });

        showToast({
          message: type === 'hot' ? 'Removed from Hot' : 'Bookmark removed',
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
      setPaperToDelete(null);
    }
  };

  const handlePaperClick = (paper: UserSavedDBPaper) => {
    setSelectedPaper(paper);
    setShowMobilePaperList(false);
  };

  const handleAddToBookmarks = async (paper: UserSavedDBPaper) => {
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

        // For hot papers, remove from list. For bookmarks, it's already bookmarked
        if (type === 'hot') {
          setPapers(prev => {
            const updated = prev.filter(p => p.id !== paper.id);
            // If deleted paper was selected, select the first paper
            if (selectedPaper?.id === paper.id) {
              setSelectedPaper(updated[0] || null);
            }
            return updated;
          });
        }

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

  const handleShare = async (paper: UserSavedDBPaper) => {
    // Use our link to the paper
    const paperUrl = `${process.env.NEXT_PUBLIC_APP_URL}/paper/${paper.id}`;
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

  const handleOpenTagSelector = (paper: UserSavedDBPaper) => {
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
          <h3 className="text-2xl font-semibold">
            {type === 'hot' ? '🎉 Great job!' : '📚 No bookmarks yet'}
          </h3>
          <p className="text-muted-foreground">
            {type === 'hot'
              ? "You've reviewed all your hot papers"
              : 'Start bookmarking papers you want to save for later'}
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

  // Map layout preference to component layout
  const componentLayout: 'list-left' | 'pdf-left' = layout === 'list-left' ? 'list-left' : 'pdf-left';

  // Unified view using reusable layout component
  return (
    <>
      <SwappableResizableLayout
        variant="sticky"
        stickyTop="120px"
        minHeight="600px"
        maxHeight="calc(100vh - 140px)"
        layout={componentLayout}
        onLayoutSwap={swapLayout}
        leftContent={
          <PaperList
            papers={papers}
            selectedPaperId={selectedPaper?.id || null}
            onSelectPaper={setSelectedPaper}
            onAddToProject={handleAddToProject}
            onAddToBookmarks={type === 'hot' ? handleAddToBookmarks : undefined}
            onShare={handleShare}
            onOpenTagSelector={handleOpenTagSelector}
            onDelete={handleDelete}
            deletingPaper={deletingPaper}
            hideTimeRemaining={type === 'bookmark'}
          />
        }
        rightContent={
          selectedPaper ? (
            <PDFCacheProvider key={selectedPaper.id}>
              <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} autoLoadPdf={false} />
            </PDFCacheProvider>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Select a paper to view PDF
            </div>
          )
        }
        showMobileSheet={showMobilePaperList}
        onMobileSheetChange={setShowMobilePaperList}
        mobileSheetContent={
          <PaperList
            papers={papers}
            selectedPaperId={selectedPaper?.id || null}
            onSelectPaper={(paper) => {
              setSelectedPaper(paper);
              setShowMobilePaperList(false);
            }}
            onAddToProject={handleAddToProject}
            onAddToBookmarks={type === 'hot' ? handleAddToBookmarks : undefined}
            onShare={handleShare}
            onOpenTagSelector={handleOpenTagSelector}
            onDelete={handleDelete}
            deletingPaper={deletingPaper}
            hideTimeRemaining={type === 'bookmark'}
          />
        }
        mobileButtonLabel="Papers"
        mobileButtonCount={papers.length}
      />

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

      <ConfirmDeleteDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={confirmDelete}
        title={type === 'hot' ? 'Remove from Hot?' : 'Remove bookmark?'}
        description={type === 'hot'
          ? 'This paper will be removed from your Hot list. This action cannot be undone.'
          : 'This paper will be removed from your bookmarks. This action cannot be undone.'
        }
        confirmText="Remove"
      />
    </>
  );
}
