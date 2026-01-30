"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "./ui/button";
import {
  ArrowUpDown,
  Loader2,
  MoreVertical,
  RotateCw,
  X,
  FileText,
  Info,
  Download,
  Notebook,
  ArrowLeft,
  PanelLeftOpen,
  MousePointer2,
  Square,
  ChevronLeft,
  ChevronRight,
  ZoomOut,
  ZoomIn,
  Maximize2,
  ExternalLink,
  Upload,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import PublishButton from "./PublishButton";
import ProjectGraphView from "./ProjectGraphView";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import PaperPdfViewer, { NoPdfInfo } from "./PaperPdfViewer";
import PaperMetadataView from "./PaperMetadataView";
import { useLayoutPreference } from "@/hooks/useLayoutPreference";
import { usePdfVisibility } from "@/hooks/usePdfVisibility";
import { useProjectSelection } from "@/hooks/useProjectSelection";
import { PDFCacheProvider } from "@/lib/pdfCache";
import PaperList from "./PaperList";
import BookmarkDialog from "./BookmarkDialog";
import { useToast } from "./ui/toast";
import { useQuotaStore } from "@/lib/store";
import SwappableResizableLayout from "./SwappableResizableLayout";
import ProjectNotes from "./ProjectNotes";
import ExportDropdown from "./ExportDropdown";
import { DBPaper } from "@/lib/papers";
import { UserSavedDBPaper } from "./HotPapersList";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import MetadataDrawer from "./MetadataDrawer";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

interface ProjectPaper extends DBPaper {
  added_at?: string;
}

function extractDomain(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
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
  onUploadPdf,
}: {
  isHiding: boolean;
  noPdfInfo?: NoPdfInfo | null;
  onUploadPdf?: (file: File) => Promise<void>;
}) {
  const [showAllSources, setShowAllSources] = useState(false);
  const [uploadState, setUploadState] = useState<
    "idle" | "uploading" | "success" | "error"
  >("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Get unique sources with PDF URLs or landing pages
  const sources =
    noPdfInfo?.locations?.filter(
      (loc) => loc.pdf_url || loc.landing_page_url,
    ) || [];

  const displayedSources = showAllSources ? sources : sources.slice(0, 4);
  const hasMoreSources = sources.length > 4;

  const getSourceName = (loc: (typeof sources)[0]) =>
    loc.source?.display_name ||
    extractDomain(loc.landing_page_url || loc.pdf_url) ||
    "Unknown Source";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadPdf) {
      setUploadState("uploading");
      setUploadError(null);
      try {
        await onUploadPdf(file);
        setUploadState("success");
      } catch (err) {
        setUploadState("error");
        setUploadError(
          err instanceof Error ? err.message : "Upload failed",
        );
      }
    }
    if (e.target) e.target.value = "";
  };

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
            <div className="bg-card border border-border shadow-lg rounded-sm flex flex-col items-center justify-center gap-6 w-full h-full max-w-3xl p-8">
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
                  {displayedSources.map((loc, i) => {
                    const name = getSourceName(loc);
                    return (
                      <div key={i} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-muted-foreground truncate">
                            {name}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {loc.landing_page_url && (
                            <a
                              href={loc.landing_page_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 hover:bg-muted rounded-md text-xs transition-colors"
                            >
                              <span className="truncate">Page</span>
                              <ExternalLink className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                            </a>
                          )}
                          {loc.pdf_url && (
                            <a
                              href={loc.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 hover:bg-muted rounded-md text-xs transition-colors"
                            >
                              <span className="truncate">PDF</span>
                              <ExternalLink className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {hasMoreSources && (
                    <button
                      onClick={() => setShowAllSources(!showAllSources)}
                      className="flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
                    >
                      {showAllSources ? (
                        <>
                          Show less <ChevronUp className="h-3 w-3" />
                        </>
                      ) : (
                        <>
                          Show all ({sources.length}) <ChevronDown className="h-3 w-3" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Upload PDF button */}
              {onUploadPdf && (
                <div className="flex flex-col items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {uploadState === "uploading" ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Uploading PDF...
                      </p>
                    </div>
                  ) : uploadState === "error" ? (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-sm text-red-600">
                        {uploadError || "Upload failed"}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setUploadState("idle");
                          fileInputRef.current?.click();
                        }}
                        className="gap-2"
                      >
                        <Upload className="h-4 w-4" />
                        Try Again
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2"
                    >
                      <Upload className="h-4 w-4" />
                      Upload PDF
                    </Button>
                  )}
                </div>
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

type SortPreference = 'newest' | 'oldest' | 'most_cited' | 'least_cited';

interface ProjectDetailContentProps {
  projectId: string;
  papers: ProjectPaper[];
  projectName?: string;
  isDefault?: boolean;
  isPublic?: boolean;
  slug?: string | null;
  initialSortPreference?: SortPreference;
}

export default function ProjectDetailContent({
  projectId,
  papers: initialPapers,
  projectName,
  isDefault,
  isPublic,
  slug,
  initialSortPreference = 'newest',
}: ProjectDetailContentProps) {
  // Transform papers to match PaperListPaper format
  // Use added_at (when paper was added to project) as saved_at
  const papersWithSavedAt: UserSavedDBPaper[] = initialPapers.map((p) => ({
    ...p,
    saved_at: p.added_at || new Date().toISOString(), // Use added_at from project_works
  }));

  // Project selection persistence
  const { saveSelection, getSavedPaperId } = useProjectSelection(projectId);

  const searchParams = useSearchParams();
  const router = useRouter();

  const [papers, setPapers] = useState<UserSavedDBPaper[]>(papersWithSavedAt);
  const [sortPreference, setSortPreference] = useState<SortPreference>(initialSortPreference);

  const sortPapers = useCallback((list: UserSavedDBPaper[], sort: SortPreference) => {
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'newest':
          return (b.publication_date || '').localeCompare(a.publication_date || '');
        case 'oldest':
          return (a.publication_date || '').localeCompare(b.publication_date || '');
        case 'most_cited':
          return (b.cited_by_count || 0) - (a.cited_by_count || 0);
        case 'least_cited':
          return (a.cited_by_count || 0) - (b.cited_by_count || 0);
        default:
          return 0;
      }
    });
  }, []);

  const sortedPapers = useMemo(() => sortPapers(papers, sortPreference), [papers, sortPreference, sortPapers]);

  const handleSortChange = useCallback(async (sort: SortPreference) => {
    setSortPreference(sort);
    // Persist to DB
    try {
      await fetch(`/api/projects/${projectId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sort_preference: sort }),
      });
    } catch {}
  }, [projectId]);

  // Always initialize to first paper to match SSR (no localStorage on server).
  // Restoration from URL/localStorage happens in useEffect after hydration.
  const [selectedPaper, setSelectedPaperState] =
    useState<UserSavedDBPaper | null>(papersWithSavedAt[0] || null);

  // Memoized wrapper to save selection when paper changes - also triggers loading state
  const setSelectedPaper = useCallback(
    (paper: UserSavedDBPaper | null) => {
      setSelectedPaperState((prev) => {
        // Only trigger loading if changing to a different paper
        if (paper && paper.id !== prev?.id) {
          setIsPdfLoading(true);
          setIsSkeletonHiding(false);
          setShowSkeleton(true);
          setNoPdfInfo(null); // Reset no PDF state for new paper
        }
        return paper;
      });
      saveSelection(paper?.id || null);
    },
    [saveSelection],
  );

  // Track whether initial URL restore has completed, so URL sync effect
  // doesn't overwrite the paper param before the state update takes effect
  const urlInitializedRef = useRef(false);

  // Restore selected paper from URL param (priority) or localStorage after hydration.
  // Uses window.location directly because useSearchParams may be empty during SSR hydration.
  // Also remember this project as the last visited.
  useEffect(() => {
    let restored = false;
    // Try URL param first
    const params = new URLSearchParams(window.location.search);
    const paperParam = params.get("paper");
    if (paperParam) {
      const fullId = paperParam.startsWith("http") ? paperParam : `https://openalex.org/${paperParam}`;
      const urlPaper = papersWithSavedAt.find((p) => p.id === fullId);
      if (urlPaper) {
        setSelectedPaperState(urlPaper);
        saveSelection(urlPaper.id);
        restored = true;
      }
    }
    // Fall back to localStorage
    if (!restored) {
      const savedPaperId = getSavedPaperId();
      if (savedPaperId) {
        const savedPaper = papersWithSavedAt.find((p) => p.id === savedPaperId);
        if (savedPaper) {
          setSelectedPaperState(savedPaper);
        }
      }
    }
    // Save this project as the last visited for navigation restoration
    try {
      localStorage.setItem("paperswipe-last-visited-project", projectId);
    } catch {}
    // Mark initialization complete so URL sync effect can start running
    urlInitializedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Listen for papers added to this project from other components (e.g. SearchBar)
  useEffect(() => {
    const handleExternalPaperAdd = (e: Event) => {
      const { projectId: targetProjectId, paper } = (e as CustomEvent).detail;
      if (targetProjectId !== projectId || !paper) return;
      setPapers((prev) => {
        if (prev.some((p) => p.id === paper.id)) return prev;
        return [...prev, { ...paper, saved_at: new Date().toISOString() }];
      });
    };
    window.addEventListener("paper-added-to-project", handleExternalPaperAdd);
    return () =>
      window.removeEventListener(
        "paper-added-to-project",
        handleExternalPaperAdd
      );
  }, [projectId]);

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
    setSelectedPaperState((currentPaper) => {
      if (currentPaper && currentPaper.id === info.id) {
        setIsPdfLoading(false);
        setNoPdfInfo(info);
        // Keep skeleton visible but stop hiding animation
        setIsSkeletonHiding(false);
      }
      return currentPaper;
    });
  }, []);
  const [selectedExternalCitation, setSelectedExternalCitation] = useState<
    string | null
  >(null);
  const [activeTab, setActiveTab] = useState<"papers" | "notes">("papers");
  const [userTier, setUserTier] = useState<"free" | "pro" | "lifetime">("free");
  const [loadingTier, setLoadingTier] = useState(true);

  // Initialize showGraph from URL query parameter
  const [showGraph, setShowGraph] = useState(
    () => searchParams.get("view") === "graph",
  );
  const [graphFilterMode, setGraphFilterMode] = useState<1 | 2 | 3>(1);
  const [extractingCitations, setExtractingCitations] = useState(false);
  const [exportingCitations, setExportingCitations] = useState<
    "bibtex" | "ris" | null
  >(null);

  // Fetch user subscription tier
  useEffect(() => {
    const fetchUserTier = async () => {
      try {
        const response = await fetch("/api/profile");
        if (response.ok) {
          const data = await response.json();
          setUserTier(data.subscription_tier || "free");
        }
      } catch (error) {
        console.error(
          "[ProjectDetailContent] Error fetching user tier:",
          error,
        );
      } finally {
        setLoadingTier(false);
      }
    };

    fetchUserTier();
  }, []);

  // Sync URL when showGraph or selectedPaper changes
  // Skip until initial URL restore is complete to avoid overwriting the paper param
  useEffect(() => {
    if (!urlInitializedRef.current) return;

    const params = new URLSearchParams(searchParams.toString());
    let changed = false;

    // Sync view param
    const currentView = params.get("view");
    if (showGraph && currentView !== "graph") {
      params.set("view", "graph");
      changed = true;
    } else if (!showGraph && currentView === "graph") {
      params.delete("view");
      changed = true;
    }

    // Sync paper param
    const currentPaperParam = params.get("paper");
    const shortId = selectedPaper?.id?.replace(/^https:\/\/openalex\.org\//, "") || null;
    if (shortId && currentPaperParam !== shortId) {
      params.set("paper", shortId);
      changed = true;
    } else if (!shortId && currentPaperParam) {
      params.delete("paper");
      changed = true;
    }

    if (changed) {
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [showGraph, selectedPaper, searchParams, router]);

  // Trigger citation extraction on initial load if graph view is requested
  useEffect(() => {
    const initialView = searchParams.get("view");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState<UserSavedDBPaper | null>(
    null,
  );
  const [sidePanelView, setSidePanelView] = useState<"info" | "pdf">("info");
  const [timeBasedLayout, setTimeBasedLayout] = useState(false);
  const [selectedCitationCount, setSelectedCitationCount] = useState<
    number | undefined
  >(undefined);
  const [metadataDrawerOpen, setMetadataDrawerOpen] = useState(false);
  const [drawerPaper, setDrawerPaper] = useState<UserSavedDBPaper | null>(null);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [isSkeletonHiding, setIsSkeletonHiding] = useState(false);
  // Start with skeleton visible if we have a paper selected (for initial load)
  const [showSkeleton, setShowSkeleton] = useState(() => papersWithSavedAt.length > 0);
  const [noPdfInfo, setNoPdfInfo] = useState<NoPdfInfo | null>(null);
  const { layout, swapLayout } = useLayoutPreference();
  const { showPdf, togglePdf } = usePdfVisibility();
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();

  // Handle PDF upload from the "No PDF" skeleton state
  // Uses direct Supabase Storage upload to bypass Vercel body size limits
  const handleUploadPdf = useCallback(
    async (file: File) => {
      if (!selectedPaper?.id) return;
      const shortId = selectedPaper.id.replace(/^https:\/\/openalex\.org\//, "");
      try {
        const { processPDF } = await import("@/lib/pdf-utils");
        const { createClient } = await import("@/lib/supabase/client");
        const processed = await processPDF(file);

        // Upload directly to Supabase Storage
        const storagePath = `${processed.hash}.pdf`;
        const supabase = createClient();

        const { error: storageError } = await supabase.storage
          .from("user-pdfs")
          .upload(storagePath, processed.blob, {
            contentType: "application/pdf",
            upsert: false,
          });

        // Ignore duplicate — file already exists and can be reused
        if (
          storageError &&
          !storageError.message?.includes("already exists") &&
          !storageError.message?.includes("Duplicate")
        ) {
          throw new Error(`Storage upload failed: ${storageError.message}`);
        }

        // Register in database
        const response = await fetch(`/api/works/${shortId}/register-upload`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hash: processed.hash,
            fileSize: processed.compressedSize,
            originalSize: processed.originalSize,
          }),
        });

        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || "Upload failed");
        }

        showToast({ message: "PDF uploaded successfully", type: "success" });
        // Re-select the paper to trigger PDF reload
        const paper = selectedPaper;
        setSelectedPaper(null);
        setTimeout(() => setSelectedPaper(paper), 100);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Upload failed";
        showToast({ message, type: "error" });
        throw error; // Re-throw so skeleton can show error state
      }
    },
    [selectedPaper, showToast, setSelectedPaper],
  );

  // Handle showing paper info in drawer (uses currently selected paper)
  const handleShowInfo = () => {
    if (selectedPaper) {
      setDrawerPaper(selectedPaper);
      setMetadataDrawerOpen(true);
    }
  };

  // Handle export of project papers as citations
  const handleExport = async (format: "bibtex" | "ris") => {
    if (papers.length === 0) {
      showToast({
        message: "No papers to export",
        type: "error",
      });
      return;
    }

    setExportingCitations(format);

    try {
      const response = await fetch(
        `/api/projects/${projectId}/export?format=${format}`,
      );

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ error: "Unknown error" }));
        throw new Error(errorData.error || "Failed to export citations");
      }

      // Get the filename from the Content-Disposition header
      const contentDisposition = response.headers.get("content-disposition");
      let filename = `papers_${new Date().toISOString().split("T")[0]}.${format === "bibtex" ? "bib" : "ris"}`;

      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match) {
          filename = match[1];
        }
      }

      // Create blob and trigger download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({
        message: `Exported ${papers.length} papers as ${format.toUpperCase()}`,
        type: "success",
      });
    } catch (error: any) {
      console.error("[Citation Export] Error:", error);
      showToast({
        message: error.message || "Failed to export citations",
        type: "error",
      });
    } finally {
      setExportingCitations(null);
    }
  };

  // Handle graph toggle with automatic citation extraction
  const handleGraphToggle = async () => {
    if (!showGraph) {
      // Switching to graph view - show layout immediately, then extract citations
      setShowGraph(true);
    } else {
      // Switching back to list view
      setShowGraph(false);
    }
  };

  // Handler functions for paper actions
  const handleAddToProject = (paper: UserSavedDBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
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
        showToast({ message: "Paper bookmarked", type: "success" });
      } else {
        showToast({ message: "Failed to bookmark paper", type: "error" });
      }
    } catch (error) {
      console.error("Error bookmarking paper:", error);
      showToast({ message: "Failed to bookmark paper", type: "error" });
    }
  };

  const handleShare = async (paper: UserSavedDBPaper) => {
    const shareText = `${paper.title}\n\nRead on PaperSwipe:\n${process.env.NEXT_PUBLIC_APP_URL}/paper/${paper.id}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: paper.title,
          text: shareText,
        });
      } catch (error) {
        console.error("Error sharing:", error);
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(shareText);
        showToast({ message: "Link copied to clipboard", type: "success" });
      } catch (error) {
        showToast({ message: "Failed to copy link", type: "error" });
      }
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
      const response = await fetch(
        `/api/projects/${projectId}/papers/${paperToDelete.id}`,
        {
          method: "DELETE",
        },
      );

      if (response.ok) {
        // Remove paper from UI
        setPapers((prev) => {
          const updated = prev.filter((p) => p.id !== paperToDelete.id);
          // Select the first paper if available
          setSelectedPaper(updated[0] || null);
          return updated;
        });

        showToast({ message: "Paper removed from project", type: "success" });
      } else {
        showToast({ message: "Failed to remove paper", type: "error" });
      }
    } catch (error) {
      console.error("Error removing paper:", error);
      showToast({ message: "Failed to remove paper", type: "error" });
    } finally {
      setDeletingPaper(null);
      setPaperToDelete(null);
    }
  };

  const handleProjectConfirm = async (targetProjectId: string | null) => {
    if (!selectedPaper || !targetProjectId) return;

    try {
      const response = await fetch(`/api/projects/${targetProjectId}/papers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          paper: selectedPaper,
        }),
      });

      if (response.ok) {
        showToast({ message: "Paper added to project", type: "success" });
        // If added to the current project, update the local list
        if (targetProjectId === projectId) {
          const alreadyExists = papers.some((p) => p.id === selectedPaper.id);
          if (!alreadyExists) {
            const paperWithSavedAt: UserSavedDBPaper = {
              ...selectedPaper,
              saved_at: new Date().toISOString(),
            };
            setPapers((prev) => [...prev, paperWithSavedAt]);
          }
        }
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

  const handlePaperAdded = useCallback(
    (newPaper: any) => {
      // Add the new paper to the list
      // Use current time as saved_at since this paper was just added
      const paperWithSavedAt: UserSavedDBPaper = {
        ...newPaper,
        saved_at: new Date().toISOString(),
      };

      setPapers((prev) => [...prev, paperWithSavedAt]);
      setSelectedPaper(paperWithSavedAt);
      setSelectedExternalCitation(null);
    },
    [setSelectedPaper],
  );

  // Memoized PDF viewer panel to prevent remounts on tab switch
  const pdfViewerContent = useMemo(() => {
    // Show metadata view for external citations
    if (selectedExternalCitation) {
      return (
        <PaperMetadataView
          citationId={selectedExternalCitation}
          projectId={projectId}
          onPaperAdded={handlePaperAdded}
          onClose={() => {
            setSelectedExternalCitation(null);
            // Restore previous paper selection if available
            if (papers.length > 0 && !selectedPaper) {
              setSelectedPaper(papers[0]);
            }
          }}
        />
      );
    }

    // Show empty state
    if (!selectedPaper) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <p className="mb-2">Select a paper to view</p>
            <p className="text-sm">Click on a paper from the list or graph</p>
          </div>
        </div>
      );
    }

    // Show PDF viewer for project papers with loading skeleton
    return (
      <div className="relative h-full w-full">
        {showSkeleton && (
          <PdfLoadingSkeleton
            isHiding={isSkeletonHiding}
            noPdfInfo={noPdfInfo}
            onUploadPdf={handleUploadPdf}
          />
        )}
        <PDFCacheProvider>
          <PaperPdfViewer
            key={selectedPaper.id}
            paper={selectedPaper}
            projectId={projectId}
            enableAnnotations
            showPdf={showPdf}
            onPdfLoaded={handlePdfLoaded}
            onNoPdf={handleNoPdf}
          />
        </PDFCacheProvider>
      </div>
    );
  }, [
    selectedExternalCitation,
    selectedPaper,
    projectId,
    papers,
    handlePaperAdded,
    setSelectedPaper,
    showPdf,
    showSkeleton,
    isSkeletonHiding,
    handlePdfLoaded,
    noPdfInfo,
    handleNoPdf,
    handleUploadPdf,
  ]);

  // Left panel with integrated controls (as JSX variable to avoid remounting)
  const leftPanelContent = (
    <div className="h-full flex flex-col">
      {/* Tab bar */}
      <div className="flex items-center border-b mb-2">
        <Button
          variant={activeTab === "papers" ? "secondary" : "ghost"}
          size="sm"
          className="h-8 text-xs gap-1.5 rounded-none border-b-2"
          onClick={() => setActiveTab("papers")}
        >
          Papers ({papers.length})
        </Button>
        <Button
          variant={activeTab === "notes" ? "secondary" : "ghost"}
          size="sm"
          className="h-8 text-xs gap-1.5 rounded-none border-b-2"
          onClick={() => setActiveTab("notes")}
        >
          <Notebook className="h-3.5 w-3.5" />
          Notes
        </Button>
      </div>

      {/* Render content based on active tab */}
      {activeTab === "notes" ? (
        <div className="flex-1 overflow-hidden">
          {loadingTier ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ProjectNotes projectId={projectId} userTier={userTier} />
          )}
        </div>
      ) : (
        <>
          {/* Integrated controls bar for papers tab */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <div className="flex items-center gap-2">
              <Button
                onClick={handleGraphToggle}
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                disabled={extractingCitations}
              >
                {extractingCitations
                  ? "Loading..."
                  : showGraph
                    ? "Papers"
                    : "Graph"}
              </Button>
              <span className="text-xs text-muted-foreground">
                {papers.length} {papers.length === 1 ? "paper" : "papers"}
              </span>
              {papers.length > 0 && (
                <ExportDropdown
                  projectId={projectId}
                  variant="ghost"
                  size="sm"
                />
              )}
              {papers.length > 1 && !showGraph && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-8 text-xs gap-1">
                      <ArrowUpDown className="h-3 w-3" />
                      {sortPreference === 'newest' ? 'Newest' : sortPreference === 'oldest' ? 'Oldest' : sortPreference === 'most_cited' ? 'Most cited' : 'Least cited'}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => handleSortChange('newest')}>
                      {sortPreference === 'newest' && '✓ '}Newest first
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSortChange('oldest')}>
                      {sortPreference === 'oldest' && '✓ '}Oldest first
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSortChange('most_cited')}>
                      {sortPreference === 'most_cited' && '✓ '}Most cited
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleSortChange('least_cited')}>
                      {sortPreference === 'least_cited' && '✓ '}Least cited
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="flex items-center gap-2">
              <PublishButton
                projectId={projectId}
                projectName={projectName || ""}
                isPublic={isPublic || false}
                slug={slug || null}
              />
              {/* Debug menu */}
              {showGraph && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      disabled={extractingCitations}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                      Graph Filter
                    </div>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(1)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 1}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>Project Papers Only</span>
                      <span className="text-xs text-muted-foreground">
                        Direct connections only
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(2)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 2}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>Connecting References</span>
                      <span className="text-xs text-muted-foreground">
                        References cited by 2+ papers
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(3)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 3}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>All References</span>
                      <span className="text-xs text-muted-foreground">
                        Show all cited papers
                      </span>
                    </div>
                  </DropdownMenuItem>
                  <div className="border-t my-1"></div>
                  <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                    Export Papers
                  </div>
                  <DropdownMenuItem
                    onClick={() => handleExport("bibtex")}
                    disabled={exportingCitations !== null}
                  >
                    {exportingCitations === "bibtex" ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 mr-2" />
                    )}
                    Export as BibTeX
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleExport("ris")}
                    disabled={exportingCitations !== null}
                  >
                    {exportingCitations === "ris" ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 mr-2" />
                    )}
                    Export as RIS
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            </div>
          </div>

          {/* Content area */}
          <div className="flex-1 overflow-hidden">
            {extractingCitations ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center max-w-md px-6">
                  <div className="mb-4 flex justify-center">
                    <Loader2 className="h-12 w-12 animate-spin text-primary" />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">
                    Extracting Citations
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Analyzing your papers to discover referenced works and build
                    the citation network...
                  </p>
                  <p className="text-xs text-muted-foreground">
                    This may take a moment for the first time. Results will be
                    cached for future use.
                  </p>
                </div>
              </div>
            ) : showGraph ? (
              <ProjectGraphView
                projectId={projectId}
                papers={papers}
                selectedPaperId={
                  selectedPaper?.id || selectedExternalCitation || null
                }
                filterMode={graphFilterMode}
                onNodeClick={(nodeId, isExternal) => {
                  if (isExternal) {
                    // External citation clicked - show metadata view
                    setSelectedExternalCitation(nodeId);
                    setSelectedPaper(null);
                  } else {
                    // Project paper clicked - show PDF viewer
                    const paper = papers.find((p) => p.id === nodeId);
                    if (paper) {
                      setSelectedPaper(paper);
                      setSelectedExternalCitation(null);
                    }
                  }
                }}
              />
            ) : (
              <PaperList
                papers={sortedPapers}
                selectedPaperId={selectedPaper?.id || null}
                onSelectPaper={setSelectedPaper}
                onAddToProject={handleAddToProject}
                onAddToBookmarks={handleAddToBookmarks}
                onShare={handleShare}
                onDelete={handleDelete}
                deletingPaper={deletingPaper}
                hideProjectActions
                hideTimeRemaining
              />
            )}
          </div>
        </>
      )}
    </div>
  );

  // Map layout preference to component layout
  const componentLayout: "list-left" | "pdf-left" =
    layout === "list-left" ? "list-left" : "pdf-left";

  // Header component for reuse
  const headerContent = (
    <div className="flex-shrink-0 mb-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/me/projects"
            onClick={() => {
              try { localStorage.removeItem("paperswipe-last-visited-project"); } catch {}
            }}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">{projectName}</h1>
            {isDefault && (
              <span className="text-xs text-muted-foreground">(Default)</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* PDF visibility toggle */}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <label
                  className="flex items-center gap-2 cursor-pointer select-none"
                  onClick={(e) => {
                    e.preventDefault();
                    togglePdf();
                  }}
                >
                  <span className="text-xs text-muted-foreground">
                    Always show PDF
                  </span>
                  <div className="relative inline-block w-9 h-5">
                    <div
                      className={`w-full h-full rounded-full transition-colors ${
                        showPdf
                          ? "bg-slate-500 dark:bg-slate-400"
                          : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    ></div>
                    <div
                      className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${
                        showPdf ? "translate-x-4" : "translate-x-0"
                      }`}
                    ></div>
                  </div>
                </label>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[250px]">
                <p>
                  When you upload your PDF, it takes priority. Otherwise, open
                  source PDF links are used, which might not always work.
                </p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          {/* Paper Info button - only show when PDF view is active */}
          {selectedPaper && showPdf && (
            <Button
              onClick={handleShowInfo}
              variant="ghost"
              size="sm"
              className="h-8 text-xs gap-1"
              title="Paper Info"
            >
              <Info className="h-3.5 w-3.5" />
              Info
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  // Full-width graph view with side panel
  if (showGraph) {
    return (
      <>
        {headerContent}
        <div className="w-full flex-1 min-h-0">
          <div className="flex gap-4 h-full">
            {/* Graph takes most of the space */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* Graph controls bar */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b">
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleGraphToggle}
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs"
                    disabled={extractingCitations}
                  >
                    Papers
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {papers.length} {papers.length === 1 ? "paper" : "papers"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                <PublishButton
                  projectId={projectId}
                  projectName={projectName || ""}
                  isPublic={isPublic || false}
                  slug={slug || null}
                />
                {/* Graph filter menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      disabled={extractingCitations}
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                      Graph Filter
                    </div>
                    <DropdownMenuItem onClick={() => setGraphFilterMode(1)}>
                      <input
                        type="radio"
                        checked={graphFilterMode === 1}
                        onChange={() => {}}
                        className="h-4 w-4 mr-2"
                      />
                      <div className="flex flex-col">
                        <span>Project Papers Only</span>
                        <span className="text-xs text-muted-foreground">
                          Direct connections only
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setGraphFilterMode(2)}>
                      <input
                        type="radio"
                        checked={graphFilterMode === 2}
                        onChange={() => {}}
                        className="h-4 w-4 mr-2"
                      />
                      <div className="flex flex-col">
                        <span>Connecting References</span>
                        <span className="text-xs text-muted-foreground">
                          References cited by 2+ papers
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setGraphFilterMode(3)}>
                      <input
                        type="radio"
                        checked={graphFilterMode === 3}
                        onChange={() => {}}
                        className="h-4 w-4 mr-2"
                      />
                      <div className="flex flex-col">
                        <span>All References</span>
                        <span className="text-xs text-muted-foreground">
                          Show all cited papers
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <div className="border-t my-1"></div>
                    <DropdownMenuItem
                      onClick={() => setTimeBasedLayout(!timeBasedLayout)}
                    >
                      <input
                        type="checkbox"
                        checked={timeBasedLayout}
                        onChange={() => {}}
                        className="h-4 w-4 mr-2"
                      />
                      <div className="flex flex-col">
                        <span>Time-based Layout</span>
                        <span className="text-xs text-muted-foreground">
                          Order by publication date (X-axis)
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <div className="border-t my-1"></div>
                    <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                      Export Papers
                    </div>
                    <DropdownMenuItem
                      onClick={() => handleExport("bibtex")}
                      disabled={exportingCitations !== null}
                    >
                      {exportingCitations === "bibtex" ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4 mr-2" />
                      )}
                      Export as BibTeX
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleExport("ris")}
                      disabled={exportingCitations !== null}
                    >
                      {exportingCitations === "ris" ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4 mr-2" />
                      )}
                      Export as RIS
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                </div>
              </div>

              {/* Graph area - full width */}
              <div className="flex-1 overflow-hidden">
                {extractingCitations ? (
                  <div className="flex items-center justify-center h-full border border-border rounded-lg bg-secondary/20">
                    <div className="text-center max-w-md px-6">
                      <div className="mb-4 flex justify-center">
                        <Loader2 className="h-12 w-12 animate-spin text-primary" />
                      </div>
                      <h3 className="text-lg font-semibold mb-2">
                        Extracting Citations
                      </h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        Analyzing your papers to discover referenced works and
                        build the citation network...
                      </p>
                      <p className="text-xs text-muted-foreground">
                        This may take a moment for the first time. Results will
                        be cached for future use.
                      </p>
                    </div>
                  </div>
                ) : (
                  <ProjectGraphView
                    projectId={projectId}
                    papers={papers}
                    selectedPaperId={
                      selectedPaper?.id || selectedExternalCitation || null
                    }
                    filterMode={graphFilterMode}
                    timeBasedLayout={timeBasedLayout}
                    onNodeClick={(nodeId, isExternal, nodeData) => {
                      // Store citation count from node data
                      setSelectedCitationCount(nodeData?.citationCount);
                      if (isExternal) {
                        setSelectedExternalCitation(nodeId);
                        setSelectedPaper(null);
                      } else {
                        const paper = papers.find((p) => p.id === nodeId);
                        if (paper) {
                          setSelectedPaper(paper);
                          setSelectedExternalCitation(null);
                        }
                      }
                    }}
                  />
                )}
              </div>
            </div>

            {/* Side panel for paper details - shows when paper is selected */}
            {(selectedPaper || selectedExternalCitation) && (
              <div className="w-[450px] flex-shrink-0 border border-border rounded-lg overflow-hidden bg-background flex flex-col">
                {/* Panel header with tabs */}
                <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/30">
                  <div className="flex items-center gap-1">
                    <Button
                      variant={sidePanelView === "info" ? "secondary" : "ghost"}
                      size="sm"
                      className="h-7 text-xs gap-1.5"
                      onClick={() => setSidePanelView("info")}
                    >
                      <Info className="h-3.5 w-3.5" />
                      Info
                    </Button>
                    {selectedPaper && (
                      <Button
                        variant={
                          sidePanelView === "pdf" ? "secondary" : "ghost"
                        }
                        size="sm"
                        className="h-7 text-xs gap-1.5"
                        onClick={() => setSidePanelView("pdf")}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 flex-shrink-0"
                    onClick={() => {
                      setSelectedPaper(null);
                      setSelectedExternalCitation(null);
                      setSidePanelView("info");
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Panel content */}
                <div className="flex-1 overflow-hidden">
                  {sidePanelView === "info" ? (
                    // Info view - show metadata
                    selectedExternalCitation ? (
                      <PaperMetadataView
                        citationId={selectedExternalCitation}
                        projectId={projectId}
                        onPaperAdded={handlePaperAdded}
                        onClose={() => {
                          setSelectedExternalCitation(null);
                          setSidePanelView("info");
                        }}
                      />
                    ) : selectedPaper ? (
                      <div className="h-full overflow-y-auto p-4">
                        {/* Header with title and arXiv link */}
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <h2 className="text-lg font-semibold leading-tight flex-1">
                            {selectedPaper.title}
                          </h2>
                          <a
                            href={`https://arxiv.org/abs/${selectedPaper.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-shrink-0 px-2.5 py-1 text-xs font-medium bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                          >
                            View on arXiv
                          </a>
                        </div>

                        <div className="space-y-4 text-sm">
                          {/* Authors */}
                          <div>
                            <h4 className="font-medium text-muted-foreground mb-1">
                              Authors
                            </h4>
                            <p className="text-foreground">
                              {selectedPaper.authorships
                                .map(
                                  (authorship, i) =>
                                    authorship.author.display_name,
                                )
                                .join(", ") || "Unknown"}
                            </p>
                          </div>

                          {/* Categories */}
                          {selectedPaper.topics &&
                            selectedPaper.topics.length > 0 && (
                              <div>
                                <h4 className="font-medium text-muted-foreground mb-1">
                                  Categories
                                </h4>
                                <div className="flex flex-wrap gap-1">
                                  {selectedPaper.topics.map((topic, i) => (
                                    <span
                                      key={i}
                                      className="px-2 py-0.5 bg-secondary text-secondary-foreground rounded text-xs"
                                    >
                                      {topic.field.display_name}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                          {/* Published date and Citations */}
                          <div className="flex gap-6">
                            <div>
                              <h4 className="font-medium text-muted-foreground mb-1">
                                Published
                              </h4>
                              <p className="text-foreground">
                                {selectedPaper.publication_date
                                  ? new Date(
                                      selectedPaper.publication_date,
                                    ).toLocaleDateString("en-US", {
                                      year: "numeric",
                                      month: "long",
                                      day: "numeric",
                                    })
                                  : "Unknown"}
                              </p>
                            </div>
                            {selectedCitationCount !== undefined && (
                              <div>
                                <h4 className="font-medium text-muted-foreground mb-1">
                                  Citations
                                </h4>
                                <p className="text-foreground font-semibold">
                                  {selectedCitationCount}{" "}
                                  {selectedCitationCount === 1
                                    ? "paper"
                                    : "papers"}{" "}
                                  cite this
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Abstract */}
                          <div>
                            <h4 className="font-medium text-muted-foreground mb-1">
                              Abstract
                            </h4>
                            <p className="text-foreground text-sm leading-relaxed">
                              {selectedPaper.abstract}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null
                  ) : (
                    // PDF view with loading skeleton
                    <div className="relative h-full w-full">
                      {showSkeleton && (
                        <PdfLoadingSkeleton
                          isHiding={isSkeletonHiding}
                          noPdfInfo={noPdfInfo}
                        />
                      )}
                      <PDFCacheProvider>
                        <PaperPdfViewer
                          key={selectedPaper!.id}
                          paper={selectedPaper!}
                          projectId={projectId}
                          enableAnnotations
                          showPdf={showPdf}
                          onPdfLoaded={handlePdfLoaded}
                          onNoPdf={handleNoPdf}
                        />
                      </PDFCacheProvider>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Dialogs */}
          <BookmarkDialog
            open={showBookmarkDialog}
            onClose={() => setShowBookmarkDialog(false)}
            onConfirm={handleProjectConfirm}
            paperTitle={selectedPaper?.title || ""}
          />
        </div>
      </>
    );
  }

  // Standard list view with resizable layout
  return (
    <>
      {headerContent}
      <div className="w-full flex-1 min-h-0">
        {/* Unified view using reusable layout component */}
        <SwappableResizableLayout
          variant="sticky"
          stickyTop="80px"
          minHeight="100%"
          maxHeight="100%"
          layout={componentLayout}
          onLayoutSwap={swapLayout}
          leftContent={leftPanelContent}
          rightContent={pdfViewerContent}
          showMobileSheet={showMobilePaperList}
          onMobileSheetChange={setShowMobilePaperList}
          mobileSheetContent={
            <PaperList
              papers={sortedPapers}
              selectedPaperId={selectedPaper?.id || null}
              onSelectPaper={(paper) => {
                setSelectedPaper(paper);
                setShowMobilePaperList(false);
              }}
              onAddToProject={handleAddToProject}
              onAddToBookmarks={handleAddToBookmarks}
              onShare={handleShare}
              onDelete={handleDelete}
              deletingPaper={deletingPaper}
              hideProjectActions
              hideTimeRemaining
            />
          }
          mobileButtonLabel="Papers"
          mobileButtonCount={papers.length}
        />

        {/* Dialogs */}
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleProjectConfirm}
          paperTitle={selectedPaper?.title || ""}
        />

        <ConfirmDeleteDialog
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
          onConfirm={confirmDelete}
          title="Remove from project?"
          description="This paper will be removed from this project. This action cannot be undone."
          confirmText="Remove"
        />

        {/* Metadata Drawer */}
        <MetadataDrawer
          paper={drawerPaper}
          open={metadataDrawerOpen}
          onClose={() => {
            setMetadataDrawerOpen(false);
            setDrawerPaper(null);
          }}
          projectId={projectId}
        />
      </div>
    </>
  );
}
