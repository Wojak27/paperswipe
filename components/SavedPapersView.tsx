"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Button } from "./ui/button";
import BookmarkDialog from "./BookmarkDialog";
import { useToast } from "./ui/toast";
import { useQuotaStore } from "@/lib/store";
import { NoPdfInfo } from "./PaperPdfViewer";
import PdfViewerPool, { ActivePaperStatus } from "./PdfViewerPool";
import { useLayoutPreference } from "@/hooks/useLayoutPreference";
import PaperList from "./PaperList";
import SwappableResizableLayout from "./SwappableResizableLayout";
import { UserSavedDBPaper } from "./HotPapersList";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import {
  PanelLeftOpen,
  MousePointer2,
  Square,
  ChevronLeft,
  ChevronRight,
  ZoomOut,
  ZoomIn,
  Maximize2,
  FileText,
  ExternalLink,
} from "lucide-react";

interface SavedPapersViewProps {
  papers: UserSavedDBPaper[];
  type: "hot" | "bookmark";
  showPdf?: boolean;
}

// Shimmer animation styles
const shimmerStyle = `
  @keyframes shimmer {
    0% {
      background-position: -200% 0;
    }
    100% {
      background-position: 200% 0;
    }
  }
  @keyframes fadeOut {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }
`;

// Loading skeleton for PDF viewer
function PdfLoadingSkeleton({
  isHiding,
  noPdfInfo,
}: {
  isHiding: boolean;
  noPdfInfo?: NoPdfInfo | null;
}) {
  // Get unique sources with PDF URLs or landing pages
  const sources =
    noPdfInfo?.locations?.filter(
      (loc) => loc.pdf_url || loc.landing_page_url,
    ) || [];

  return (
    <>
      <style>{shimmerStyle}</style>
      <div
        className="absolute inset-0 z-10 bg-background flex flex-col"
        style={{
          animation: isHiding ? "fadeOut 0.3s ease-out forwards" : "none",
        }}
      >
        {/* Toolbar - only show when loading (not for "No PDF" state) */}
        {!noPdfInfo && (
          <div className="border-b border-border bg-muted/30 p-2 flex items-center gap-2 flex-wrap">
            {/* Sidebar Toggle */}
            <div className="h-10 w-10 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
              <PanelLeftOpen className="h-5 w-5" />
            </div>

            <div className="w-px h-6 bg-border" />

            {/* Mode Selection */}
            <div className="flex items-center gap-1">
              <div className="h-8 gap-1.5 px-3 flex items-center rounded-md bg-primary/10 text-muted-foreground/50">
                <MousePointer2 className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Select</span>
              </div>
              <div className="h-8 gap-1.5 px-3 flex items-center rounded-md text-muted-foreground/50">
                <Square className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Area</span>
              </div>
            </div>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Page Navigation */}
            <div className="flex items-center gap-1">
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ChevronLeft className="h-4 w-4" />
              </div>
              <span className="text-xs text-muted-foreground/50 min-w-[60px] text-center">
                1 / 1
              </span>
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ChevronRight className="h-4 w-4" />
              </div>
            </div>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Zoom Controls */}
            <div className="flex items-center gap-1">
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ZoomOut className="h-4 w-4" />
              </div>
              <div className="h-8 px-2 flex items-center justify-center rounded-md text-xs text-muted-foreground/50 min-w-[50px]">
                Fit
              </div>
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ZoomIn className="h-4 w-4" />
              </div>
            </div>

            <div className="w-px h-6 bg-border" />

            {/* Fullscreen Button */}
            <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
              <Maximize2 className="h-4 w-4" />
            </div>
          </div>
        )}

        {/* Content area - either shimmer or "No PDF" message */}
        <div className="flex-1 flex items-center justify-center overflow-hidden p-4">
          {noPdfInfo ? (
            // No PDF available - show message with source buttons
            <div className="bg-card border border-border shadow-lg rounded-sm flex flex-col items-center justify-center p-8 gap-6 w-full h-full max-w-3xl">
              <FileText className="h-16 w-16 text-muted-foreground/50" />
              <div className="text-center">
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No PDF Available
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  We couldn&apos;t find an open access PDF for this paper. You
                  can try one of the sources below or upload your own PDF.
                </p>
              </div>

              {/* Source buttons */}
              {sources.length > 0 && (
                <div className="flex flex-col gap-2 w-full max-w-sm">
                  <p className="text-xs text-muted-foreground text-center mb-1">
                    Available sources:
                  </p>
                  {sources.slice(0, 4).map((loc, i) => (
                    <a
                      key={i}
                      href={loc.pdf_url || loc.landing_page_url || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-4 py-2 bg-muted/50 hover:bg-muted rounded-md text-sm transition-colors"
                    >
                      <span className="truncate font-medium">
                        {loc.source?.display_name || "Unknown Source"}
                      </span>
                      <ExternalLink className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    </a>
                  ))}
                </div>
              )}

              {/* OpenAlex link */}
              {noPdfInfo.id && (
                <a
                  href={
                    noPdfInfo.id.startsWith("http")
                      ? noPdfInfo.id
                      : `https://openalex.org/${noPdfInfo.id}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted-foreground hover:text-foreground underline"
                >
                  View on OpenAlex
                </a>
              )}
            </div>
          ) : (
            // Loading - show shimmer
            <div className="bg-card border border-border shadow-lg rounded-sm flex flex-col p-8 gap-4 w-full h-full max-w-3xl">
              {/* Paper header skeleton */}
              <div
                className="h-6 w-3/4 rounded"
                style={{
                  background:
                    "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 2.5s infinite",
                }}
              />
              <div
                className="h-4 w-1/2 rounded"
                style={{
                  background:
                    "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 2.5s infinite",
                }}
              />
              {/* Abstract skeleton */}
              <div className="mt-4 space-y-2">
                {[...Array(6)].map((_, i) => (
                  <div
                    key={i}
                    className="h-3 rounded"
                    style={{
                      width: i === 5 ? "60%" : "100%",
                      background:
                        "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                      backgroundSize: "200% 100%",
                      animation: "shimmer 2.5s infinite",
                      animationDelay: `${i * 0.1}s`,
                    }}
                  />
                ))}
              </div>
              {/* Content skeleton */}
              <div className="mt-6 space-y-2 flex-1">
                {[...Array(12)].map((_, i) => (
                  <div
                    key={i}
                    className="h-2.5 rounded"
                    style={{
                      width: i % 4 === 3 ? "75%" : "100%",
                      background:
                        "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                      backgroundSize: "200% 100%",
                      animation: "shimmer 2.5s infinite",
                      animationDelay: `${i * 0.05}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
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
        setNoPdfInfo(null);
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
      // Keep skeleton visible but stop hiding animation
      setIsSkeletonHiding(false);
    }
  }, [selectedPaper]);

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
        <Button size="lg" onClick={() => (window.location.href = "/deck")}>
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
                />
              )}
              <PdfViewerPool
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
