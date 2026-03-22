"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from '@/components/ui/button';
import BookmarkDialog from "@/components/paper-details/BookmarkDialog";
import { useToast } from '@/components/ui/toast';
import { useQuotaStore } from "@/lib/store";
import { NoPdfInfo, isCachedNoPdf } from "@/components/pdf-viewer/PaperPdfViewer";
import PdfViewerPool, { ActivePaperStatus, PdfViewerPoolHandle } from "@/components/pdf-viewer/PdfViewerPool";
import PdfLoadingSkeleton from "@/components/pdf-viewer/PdfLoadingSkeleton";
import { useLayoutPreference } from "@/hooks/useLayoutPreference";
import PaperList from "@/components/paper-details/PaperList";
import SwappableResizableLayout from "@/components/navigation-layout/SwappableResizableLayout";
import { UserSavedDBPaper } from "@/components/saved-papers/HotPapersList";
import ConfirmDeleteDialog from "@/components/shared-ui/ConfirmDeleteDialog";
interface SavedPapersViewProps {
  papers: UserSavedDBPaper[];
  type: "hot" | "bookmark";
  showPdf?: boolean;
}

export default function SavedPapersView({
  papers: initialPapers,
  type,
  showPdf = true,
}: SavedPapersViewProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [papers, setPapers] = useState(initialPapers);
  const [selectedPaper, setSelectedPaper] = useState<UserSavedDBPaper | null>(
    initialPapers[0] || null,
  );

  // Track whether initial URL restore has completed
  const urlInitializedRef = useRef(false);

  // Restore selected paper from URL param after hydration
  // Uses window.location directly because useSearchParams may be empty during SSR hydration
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paperParam = params.get("paper");
    if (paperParam) {
      const fullId = paperParam.startsWith("http") ? paperParam : `https://openalex.org/${paperParam}`;
      const found = initialPapers.find((p) => p.id === fullId);
      if (found) {
        setSelectedPaper(found);
      }
    }
    urlInitializedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Sync selected paper to URL — skip until initial restore is done
  useEffect(() => {
    if (!urlInitializedRef.current) return;

    const params = new URLSearchParams(searchParams.toString());
    const shortId = selectedPaper?.id?.replace(/^https:\/\/openalex\.org\//, "") || null;
    const currentPaperParam = params.get("paper");

    if (shortId && currentPaperParam !== shortId) {
      params.set("paper", shortId);
      router.replace(`?${params.toString()}`, { scroll: false });
    } else if (!shortId && currentPaperParam) {
      params.delete("paper");
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [selectedPaper, searchParams, router]);

  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState<UserSavedDBPaper | null>(
    null,
  );
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [isSkeletonHiding, setIsSkeletonHiding] = useState(false);
  // Start with skeleton visible if we have a paper selected (for initial load)
  const [showSkeleton, setShowSkeleton] = useState(() => initialPapers.length > 0);
  const [noPdfInfo, setNoPdfInfo] = useState<NoPdfInfo | null>(null);
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();
  const { layout, swapLayout } = useLayoutPreference();

  // Handle paper selection — skeleton is controlled by pool status callback
  const handleSelectPaper = useCallback(
    (paper: UserSavedDBPaper) => {
      if (paper.id !== selectedPaper?.id) {
        if (isCachedNoPdf(paper.id)) {
          // Paper is known to have no PDF — pre-set noPdfInfo to skip shimmer
          setNoPdfInfo({ title: paper.title, locations: paper.locations, id: paper.id });
          setShowSkeleton(true);
          setIsSkeletonHiding(false);
        } else {
          setNoPdfInfo(null);
        }
      }
      setSelectedPaper(paper);
    },
    [selectedPaper?.id],
  );

  // Pool tells us whether the newly selected paper is already loaded
  const handleActivePaperStatus = useCallback((status: ActivePaperStatus) => {
    if (status === "already-loaded") {
      setIsPdfLoading(false);
      setShowSkeleton(false);
      setIsSkeletonHiding(false);
    } else if (status === "no-pdf") {
      // Cached paper with no PDF — show skeleton (for the noPdf message overlay)
      setIsPdfLoading(false);
      setShowSkeleton(true);
      setIsSkeletonHiding(false);
    } else if (status === "loading") {
      setIsPdfLoading(true);
      setShowSkeleton(true);
      setIsSkeletonHiding(false);
    }
  }, []);

  // Handle PDF load complete - trigger fadeout animation
  const handlePdfLoaded = useCallback(() => {
    setIsPdfLoading(false);
    setIsSkeletonHiding(true);
    // Remove skeleton after fadeout animation completes
    setTimeout(() => {
      setShowSkeleton(false);
      setIsSkeletonHiding(false);
    }, 300);
  }, []);

  // Handle no PDF available - keep skeleton visible with message
  // Only set if the info matches the currently selected paper
  const handleNoPdf = useCallback((info: NoPdfInfo) => {
    if (selectedPaper && selectedPaper.id === info.id) {
      setIsPdfLoading(false);
      setNoPdfInfo(info);
      setShowSkeleton(true);
      setIsSkeletonHiding(false);
    }
  }, [selectedPaper]);

  const pdfPoolRef = useRef<PdfViewerPoolHandle>(null);

  const handleRetryPdf = useCallback(() => {
    setNoPdfInfo(null);
    setShowSkeleton(true);
    setIsPdfLoading(true);
    pdfPoolRef.current?.retryActivePaper();
  }, []);

  const handleAddToProject = (paper: UserSavedDBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper || !projectId) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          paper: selectedPaper,
        }),
      });

      if (response.ok) {
        // Delete the interaction after successfully adding to project
        const deleteResponse = await fetch(
          `/api/interactions/${selectedPaper.id}`,
          {
            method: "DELETE",
          },
        );

        if (deleteResponse.ok) {
          const data = await deleteResponse.json();
          if (data.quota) {
            setQuota(
              data.quota.rights_used,
              data.quota.bookmarks_used,
              data.quota.subscription_tier,
            );
          }

          // Remove paper from UI
          setPapers((prev) => {
            const updated = prev.filter((p) => p.id !== selectedPaper.id);
            // Select the first paper if available
            setSelectedPaper(updated[0] || null);
            return updated;
          });
        }

        showToast({
          message: "Paper added to project",
          type: "success",
        });
      } else {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        showToast({
          message: errorData.error || "Failed to add to project",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error adding paper to project:", error);
      showToast({ message: "Failed to add to project", type: "error" });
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
        method: "DELETE",
      });

      if (response.ok) {
        const data = await response.json();

        if (data.quota) {
          setQuota(
            data.quota.rights_used,
            data.quota.bookmarks_used,
            data.quota.subscription_tier,
          );
        }

        // Remove paper from UI
        setPapers((prev) => {
          const updated = prev.filter((p) => p.id !== paperToDelete.id);
          // If deleted paper was selected, select the first paper
          if (selectedPaper?.id === paperToDelete.id) {
            setSelectedPaper(updated[0] || null);
          }
          return updated;
        });

        showToast({
          message: type === "hot" ? "Removed from Review" : "Bookmark removed",
          type: "success",
        });
      } else {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        showToast({
          message: errorData.error || "Failed to remove",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error deleting paper:", error);
      showToast({ message: "Failed to remove", type: "error" });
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
      const response = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperId: paper.id,
          action: "bookmark",
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.quota) {
          setQuota(
            data.quota.rights_used,
            data.quota.bookmarks_used,
            data.quota.subscription_tier,
          );
        }

        // For hot papers, remove from list. For bookmarks, it's already bookmarked
        if (type === "hot") {
          setPapers((prev) => {
            const updated = prev.filter((p) => p.id !== paper.id);
            // If deleted paper was selected, select the first paper
            if (selectedPaper?.id === paper.id) {
              setSelectedPaper(updated[0] || null);
            }
            return updated;
          });
        }

        showToast({
          message: "Added to Bookmarks",
          type: "success",
        });
      } else {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        showToast({
          message: errorData.error || "Failed to add to bookmarks",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error adding to bookmarks:", error);
      showToast({ message: "Failed to add to bookmarks", type: "error" });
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
          message: "Shared successfully",
          type: "success",
        });
      } else {
        // Fallback to clipboard
        await navigator.clipboard.writeText(shareText);
        showToast({
          message: "Link copied to clipboard",
          type: "success",
        });
      }
    } catch (error) {
      // If user cancels share dialog, error is thrown but it's not really an error
      if (error instanceof Error && error.name !== "AbortError") {
        console.error("Error sharing paper:", error);
        showToast({ message: "Failed to share", type: "error" });
      }
    }
  };

  if (papers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <div className="text-center space-y-2">
          <h3 className="text-2xl font-semibold">
            {type === "hot" ? "🎉 Great job!" : "📚 No bookmarks yet"}
          </h3>
          <p className="text-muted-foreground">
            {type === "hot"
              ? "You've reviewed all your papers"
              : "Start bookmarking papers you want to save for later"}
          </p>
        </div>
        <Button size="lg" onClick={() => (window.location.href = "/console/deck")}>
          Find more papers
        </Button>
      </div>
    );
  }

  // Map layout preference to component layout
  const componentLayout: "list-left" | "pdf-left" =
    layout === "list-left" ? "list-left" : "pdf-left";

  // Paper list component (reused in multiple places)
  const paperListContent = (
    <PaperList
      papers={papers}
      selectedPaperId={selectedPaper?.id || null}
      onSelectPaper={handleSelectPaper}
      onAddToProject={handleAddToProject}
      onAddToBookmarks={type === "hot" ? handleAddToBookmarks : undefined}
      onShare={handleShare}
      onDelete={handleDelete}
      deletingPaper={deletingPaper}
      hideTimeRemaining={type === "bookmark"}
    />
  );

  // Unified view using reusable layout component
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <SwappableResizableLayout
        variant="fixed-height"
        height="100%"
        className="flex-1"
        layout={componentLayout}
        onLayoutSwap={swapLayout}
        leftContent={paperListContent}
        rightContent={
          selectedPaper ? (
            <div className="relative h-full w-full">
              {showSkeleton && (
                <PdfLoadingSkeleton
                  isHiding={isSkeletonHiding}
                  noPdfInfo={noPdfInfo}
                  onRetry={handleRetryPdf}
                />
              )}
              <PdfViewerPool
                ref={pdfPoolRef}
                activePaper={selectedPaper}
                showPdf={showPdf}
                onPdfLoaded={handlePdfLoaded}
                onNoPdf={handleNoPdf}
                onActivePaperStatus={handleActivePaperStatus}
              />
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Select a paper to view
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
              handleSelectPaper(paper);
              setShowMobilePaperList(false);
            }}
            onAddToProject={handleAddToProject}
            onAddToBookmarks={type === "hot" ? handleAddToBookmarks : undefined}
            onShare={handleShare}
            onDelete={handleDelete}
            deletingPaper={deletingPaper}
            hideTimeRemaining={type === "bookmark"}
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

      <ConfirmDeleteDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={confirmDelete}
        title={type === "hot" ? "Remove from Review?" : "Remove bookmark?"}
        description={
          type === "hot"
            ? "This paper will be removed from your Review list. This action cannot be undone."
            : "This paper will be removed from your bookmarks. This action cannot be undone."
        }
        confirmText="Remove"
      />
    </div>
  );
}
