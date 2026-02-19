"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
// NOTE: Do NOT use useSearchParams or router.replace here.
// Next.js 14.2+ patches history.replaceState and syncs URL changes with the router,
// which re-fetches the server component and causes infinite loops.
// We use History.prototype.replaceState to bypass this.
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "./ui/button";
import {
  ArrowUpDown,
  Loader2,
  MoreVertical,
  RotateCw,
  X,
  FileText,
  Download,
  Notebook,
  ArrowLeft,
  PanelLeftOpen,
  PanelLeftClose,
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
  Tag,
  Filter,
  Search,
  Pencil,
  Check,
  Info,
  Plus,
} from "lucide-react";
import PublishButton from "./PublishButton";
import ProjectGraphView from "./ProjectGraphView";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { NoPdfInfo } from "./PaperPdfViewer";
import PdfViewerPool, { ActivePaperStatus } from "./PdfViewerPool";
import PaperMetadataView from "./PaperMetadataView";
import PaperReferencesSection from "./PaperReferencesSection";
import { useLayoutPreference } from "@/hooks/useLayoutPreference";
import { usePdfVisibility } from "@/hooks/usePdfVisibility";
import { useProjectSelection } from "@/hooks/useProjectSelection";
import PaperList from "./PaperList";
import BookmarkDialog from "./BookmarkDialog";
import { useToast } from "./ui/toast";
import { useQuotaStore } from "@/lib/store";
import SwappableResizableLayout, { type SwappableResizableLayoutHandle } from "./SwappableResizableLayout";
import ProjectNotes from "./ProjectNotes";
import ExportDropdown from "./ExportDropdown";
import TagManagementDialog from "./TagManagementDialog";
import { useTags } from "@/hooks/useTags";
import { DropdownMenuSeparator } from "./ui/dropdown-menu";
import { DBPaper } from "@/lib/papers";
import { UserSavedDBPaper } from "./HotPapersList";
import ConfirmDeleteDialog from "./ConfirmDeleteDialog";
import ZoteroImportDialog from "./ZoteroImportDialog";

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

// Special tag for "pinned" papers shown as tabs in the notes view
const SHOW_TAG_NAME = "__show__";
const SHOW_TAG_COLOR = "#6366f1";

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
        setUploadError(err instanceof Error ? err.message : "Upload failed");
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
                          Show all ({sources.length}){" "}
                          <ChevronDown className="h-3 w-3" />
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

type SortPreference = "newest" | "oldest" | "most_cited" | "least_cited" | "most_read" | "least_read";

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
  initialSortPreference = "least_read",
}: ProjectDetailContentProps) {
  // Transform papers to match PaperListPaper format
  // Use added_at (when paper was added to project) as saved_at
  const papersWithSavedAt: UserSavedDBPaper[] = initialPapers.map((p) => ({
    ...p,
    saved_at: p.added_at || new Date().toISOString(), // Use added_at from project_works
  }));

  // Project selection persistence
  const { saveSelection, getSavedPaperId } = useProjectSelection(projectId);
  const router = useRouter();

  const [papers, setPapers] = useState<UserSavedDBPaper[]>(papersWithSavedAt);

  // Sync papers when server re-renders with fresh data (e.g. after router.refresh())
  const initialPaperIds = initialPapers.map((p) => p.id).sort().join(",");
  useEffect(() => {
    setPapers(
      initialPapers.map((p) => ({
        ...p,
        saved_at: p.added_at || new Date().toISOString(),
      })),
    );
  }, [initialPaperIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refetch when navigating back to this tab
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [router]);
  const [sortPreference, setSortPreference] = useState<SortPreference>(
    initialSortPreference,
  );
  const [displayName, setDisplayName] = useState(projectName || "");
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingName, setEditingName] = useState(projectName || "");
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Reading progress state
  const [readingProgressMap, setReadingProgressMap] = useState<
    Record<string, { maxPageReached: number; totalPages: number; currentPage: number }>
  >({});
  const progressSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch reading progress for all papers
  useEffect(() => {
    if (papers.length === 0) return;
    const fetchProgress = async () => {
      try {
        const workIds = papers.map((p) => p.id).join(",");
        const res = await fetch(
          `/api/reading-progress?workIds=${encodeURIComponent(workIds)}`,
        );
        if (res.ok) {
          const { progress } = await res.json();
          const map: Record<
            string,
            { maxPageReached: number; totalPages: number; currentPage: number }
          > = {};
          for (const item of progress) {
            map[item.work_id] = {
              maxPageReached: item.max_page_reached,
              totalPages: item.total_pages,
              currentPage: item.current_page || 1,
            };
          }
          setReadingProgressMap(map);
        }
      } catch (err) {
        console.error("Failed to fetch reading progress:", err);
      }
    };
    fetchProgress();
  }, [papers]);

  const sortPapers = useCallback(
    (list: UserSavedDBPaper[], sort: SortPreference) => {
      return [...list].sort((a, b) => {
        switch (sort) {
          case "newest":
            return (b.publication_date || "").localeCompare(
              a.publication_date || "",
            );
          case "oldest":
            return (a.publication_date || "").localeCompare(
              b.publication_date || "",
            );
          case "most_cited":
            return (b.cited_by_count || 0) - (a.cited_by_count || 0);
          case "least_cited":
            return (a.cited_by_count || 0) - (b.cited_by_count || 0);
          case "least_read": {
            const progA = readingProgressMap[a.id];
            const progB = readingProgressMap[b.id];
            const pctA = progA ? progA.maxPageReached / progA.totalPages : 0;
            const pctB = progB ? progB.maxPageReached / progB.totalPages : 0;
            return pctA - pctB;
          }
          case "most_read": {
            const progA2 = readingProgressMap[a.id];
            const progB2 = readingProgressMap[b.id];
            const pctA2 = progA2 ? progA2.maxPageReached / progA2.totalPages : 0;
            const pctB2 = progB2 ? progB2.maxPageReached / progB2.totalPages : 0;
            return pctB2 - pctA2;
          }
          default:
            return 0;
        }
      });
    },
    [readingProgressMap],
  );

  const sortedPapers = useMemo(
    () => sortPapers(papers, sortPreference),
    [papers, sortPreference, sortPapers, readingProgressMap],
  );

  const handleSortChange = useCallback(
    async (sort: SortPreference) => {
      setSortPreference(sort);
      // Persist to DB
      try {
        await fetch(`/api/projects/${projectId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sort_preference: sort }),
        });
      } catch {}
    },
    [projectId],
  );

  const handleRename = useCallback(async () => {
    const trimmed = editingName.trim();
    if (!trimmed || trimmed === displayName) {
      setIsEditingName(false);
      setEditingName(displayName);
      return;
    }
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (res.ok) {
        setDisplayName(trimmed);
      }
    } catch {}
    setIsEditingName(false);
  }, [editingName, displayName, projectId]);

  useEffect(() => {
    if (isEditingName && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [isEditingName]);

  // Tags
  const workIds = useMemo(() => papers.map((p) => p.id), [papers]);
  const {
    tags,
    workTagMap,
    createTag,
    updateTag,
    deleteTag,
    reorderTags,
    assignTag,
    removeTag,
  } = useTags(workIds);
  const [showTagDialog, setShowTagDialog] = useState(false);
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);

  // "Show" tag system — pinned paper tabs in notes view
  const showTag = useMemo(
    () => tags.find((t) => t.name === SHOW_TAG_NAME),
    [tags],
  );
  const pinnedPaperIds = useMemo(() => {
    if (!showTag) return [] as string[];
    return Object.entries(workTagMap)
      .filter(([, wTags]) => wTags.some((t) => t.id === showTag.id))
      .map(([workId]) => workId);
  }, [showTag, workTagMap]);
  const pinnedPapers = useMemo(
    () => papers.filter((p) => pinnedPaperIds.includes(p.id)),
    [papers, pinnedPaperIds],
  );

  const pinnedPapersNotes = pinnedPapers.map((p) => ({
    id: p.id,
    title: p.title,
  }));

  const handleTogglePin = useCallback(
    async (workId: string) => {
      try {
        let tag = showTag;
        if (!tag) {
          tag = await createTag(SHOW_TAG_NAME, SHOW_TAG_COLOR);
        }
        const isPinned = (workTagMap[workId] || []).some(
          (t) => t.id === tag!.id,
        );
        if (isPinned) {
          await removeTag(tag.id, workId);
        } else {
          await assignTag(tag.id, workId);
        }
      } catch (error) {
        console.error("[ProjectDetailContent] Error toggling pin:", error);
      }
    },
    [showTag, workTagMap, createTag, assignTag, removeTag],
  );
  const [filterVenues, setFilterVenues] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Extract unique venues from papers
  const uniqueVenues = useMemo(() => {
    const venues = new Set<string>();
    papers.forEach((p) => {
      const loc = (p as any).primary_location || (p as any).locations?.[0];
      const venue = loc?.source?.display_name || loc?.raw_source_name;
      if (venue) venues.add(venue);
    });
    return Array.from(venues).sort();
  }, [papers]);

  const filteredPapers = useMemo(() => {
    const hasTagFilter = filterTagIds.length > 0;
    const hasVenueFilter = filterVenues.length > 0;
    if (!hasTagFilter && !hasVenueFilter) return sortedPapers;
    return sortedPapers.filter((p) => {
      const tagMatch =
        !hasTagFilter ||
        (workTagMap[p.id] || []).some((t) => filterTagIds.includes(t.id));
      const loc = (p as any).primary_location || (p as any).locations?.[0];
      const venue = loc?.source?.display_name || loc?.raw_source_name;
      const venueMatch =
        !hasVenueFilter || (venue && filterVenues.includes(venue));
      return tagMatch && venueMatch;
    });
  }, [sortedPapers, filterTagIds, filterVenues, workTagMap]);

  const searchFilteredPapers = useMemo(() => {
    if (!searchQuery.trim()) return filteredPapers;
    const q = searchQuery.toLowerCase();
    return filteredPapers.filter((p) => {
      if (p.title?.toLowerCase().includes(q)) return true;
      if (
        p.authorships?.some((a: any) =>
          a.author?.display_name?.toLowerCase().includes(q),
        )
      )
        return true;
      return false;
    });
  }, [filteredPapers, searchQuery]);

  const hasActiveFilters = filterTagIds.length > 0 || filterVenues.length > 0;
  const activeFilterCount = filterTagIds.length + filterVenues.length;

  const toggleFilterTag = useCallback((tagId: string) => {
    setFilterTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  }, []);

  const toggleFilterVenue = useCallback((venue: string) => {
    setFilterVenues((prev) =>
      prev.includes(venue) ? prev.filter((v) => v !== venue) : [...prev, venue],
    );
  }, []);

  const handleToggleTag = useCallback(
    async (tagId: string, workId: string, assigned: boolean) => {
      try {
        if (assigned) {
          await removeTag(tagId, workId);
        } else {
          await assignTag(tagId, workId);
        }
      } catch (error) {
        console.error("Error toggling tag:", error);
      }
    },
    [assignTag, removeTag],
  );

  // Always initialize to first paper to match SSR (no localStorage on server).
  // Restoration from URL/localStorage happens in useEffect after hydration.
  const [selectedPaper, setSelectedPaperState] =
    useState<UserSavedDBPaper | null>(papersWithSavedAt[0] || null);

  // Memoized wrapper to save selection when paper changes — skeleton controlled by pool status
  const setSelectedPaper = useCallback(
    (paper: UserSavedDBPaper | null) => {
      setSelectedPaperState((prev) => {
        if (paper && paper.id !== prev?.id) {
          setNoPdfInfo(null);
        }
        return paper;
      });
      saveSelection(paper?.id || null);
    },
    [saveSelection],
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

  const handleNoteSaved = useCallback(() => {
    setNotesVersion((v) => v + 1);
  }, []);

  // Debounced page change handler for reading progress
  const handlePageChange = useCallback(
    (currentPage: number, totalPages: number) => {
      if (!selectedPaper) return;
      const paperId = selectedPaper.id;

      // Optimistic UI update (only increase)
      setReadingProgressMap((prev) => ({
        ...prev,
        [paperId]: {
          maxPageReached: Math.max(
            prev[paperId]?.maxPageReached || 0,
            currentPage,
          ),
          totalPages,
          currentPage,
        },
      }));

      // Debounce the API save
      if (progressSaveTimeoutRef.current) {
        clearTimeout(progressSaveTimeoutRef.current);
      }
      progressSaveTimeoutRef.current = setTimeout(async () => {
        try {
          await fetch("/api/reading-progress", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workId: paperId,
              currentPage,
              totalPages,
            }),
          });
        } catch (err) {
          console.error("Failed to save reading progress:", err);
        }
      }, 2000);
    },
    [selectedPaper],
  );

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (progressSaveTimeoutRef.current) {
        clearTimeout(progressSaveTimeoutRef.current);
      }
    };
  }, []);


  // Restore selected paper from URL param (priority) or localStorage after hydration.
  // Uses window.location directly because useSearchParams may be empty during SSR hydration.
  // Also remember this project as the last visited.
  useEffect(() => {
    let restored = false;
    // Try URL param first
    const params = new URLSearchParams(window.location.search);
    const paperParam = params.get("paper");
    if (paperParam) {
      const fullId = paperParam.startsWith("http")
        ? paperParam
        : `https://openalex.org/${paperParam}`;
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
        handleExternalPaperAdd,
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
  const layoutRef = useRef<SwappableResizableLayoutHandle>(null);
  const [activeTab, setActiveTab] = useState<"papers" | "notes">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tab") === "notes") return "notes";
    }
    return "papers";
  });
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("note") || null;
    }
    return null;
  });
  const [userTier, setUserTier] = useState<"free" | "pro" | "lifetime">("free");
  const [loadingTier, setLoadingTier] = useState(true);
  const [notesVersion, setNotesVersion] = useState(0);

  // Initialize showGraph from URL query parameter
  const [showGraph, setShowGraph] = useState(
    () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        return params.get("view") === "graph";
      }
      return false;
    },
  );
  const [graphFilterMode, setGraphFilterMode] = useState<1 | 2 | 3>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("graphFilterMode");
      if (saved === "1" || saved === "2" || saved === "3")
        return Number(saved) as 1 | 2 | 3;
    }
    return 2; // Default: Connecting References
  });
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


  // (Citation extraction trigger removed — was a no-op)
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showZoteroImport, setShowZoteroImport] = useState(false);
  const [paperToDelete, setPaperToDelete] = useState<UserSavedDBPaper | null>(
    null,
  );
  const [sidePanelView, setSidePanelView] = useState<"info" | "pdf">("info");
  const [timeBasedLayout, setTimeBasedLayout] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("graphTimeBasedLayout") === "true";
    }
    return false;
  });
  const updateGraphFilterMode = (mode: 1 | 2 | 3) => {
    setGraphFilterMode(mode);
    localStorage.setItem("graphFilterMode", String(mode));
  };
  const toggleTimeBasedLayout = () => {
    setTimeBasedLayout((prev) => {
      const next = !prev;
      localStorage.setItem("graphTimeBasedLayout", String(next));
      return next;
    });
  };

  const [selectedCitationCount, setSelectedCitationCount] = useState<
    number | undefined
  >(undefined);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [isSkeletonHiding, setIsSkeletonHiding] = useState(false);
  // Start with skeleton visible if we have a paper selected (for initial load)
  const [showSkeleton, setShowSkeleton] = useState(
    () => papersWithSavedAt.length > 0,
  );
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
      const shortId = selectedPaper.id.replace(
        /^https:\/\/openalex\.org\//,
        "",
      );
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
        const message =
          error instanceof Error ? error.message : "Upload failed";
        showToast({ message, type: "error" });
        throw error; // Re-throw so skeleton can show error state
      }
    },
    [selectedPaper, showToast, setSelectedPaper],
  );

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
        <PdfViewerPool
          activePaper={selectedPaper}
          projectId={projectId}
          enableAnnotations
          showPdf={showPdf}
          onPdfLoaded={handlePdfLoaded}
          onNoPdf={handleNoPdf}
          onPageChange={handlePageChange}
          onActivePaperStatus={handleActivePaperStatus}
          initialPageMap={Object.fromEntries(
            Object.entries(readingProgressMap).map(([id, p]) => [id, p?.currentPage])
          )}
          projectPapers={papers}
          projectName={displayName}
          onNoteSaved={handleNoteSaved}
        />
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
    handlePageChange,
    handleActivePaperStatus,
    readingProgressMap,
    handleNoteSaved,
  ]);

  const initialNoteId = selectedNoteId;
  const onNoteSelect = setSelectedNoteId;

  const selectedPaperId = selectedPaper?.id;
  const onSelectPaper = useCallback(
    (id: string) => {
      const paper = papers.find((p) => p.id === id);
      if (paper) setSelectedPaper(paper);
    },
    [papers],
  );
  const onUnpinPaper = useCallback(
    (id: string) => handleTogglePin(id),
    [handleTogglePin],
  );
  const onPinPaper = useCallback(
    (id: string) => handleTogglePin(id),
    [handleTogglePin],
  );
  const allPapers = papers.map((p) => ({
    id: p.id,
    title: p.title,
    authorships: p.authorships,
  }));

  // Left panel with integrated controls (as JSX variable to avoid remounting)
  const leftPanelContent = (
    <div className="h-full flex flex-col">
      {/* Tab bar - Zotero-style tabs */}
      <div className="flex items-end pl-1 pt-1 border-b">
        <button
          onClick={() => setActiveTab("papers")}
          className={`relative px-3 py-1.5 text-xs font-medium border border-b-0 rounded-t transition-colors ${
            activeTab === "papers"
              ? "bg-background text-foreground border-border -mb-px z-10"
              : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
          }`}
        >
          Papers ({papers.length})
        </button>
        <button
          onClick={() => setActiveTab("notes")}
          className={`relative flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-b-0 rounded-t transition-colors ${
            activeTab === "notes"
              ? "bg-background text-foreground border-border -mb-px z-10"
              : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
          }`}
        >
          <Notebook className="h-3 w-3" />
          Notes
        </button>
        <button
          onClick={() => layoutRef.current?.toggleList()}
          className="relative flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-t transition-colors text-muted-foreground hover:bg-muted/60 hover:text-foreground ml-auto mr-1"
          title="Toggle panel"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Render content based on active tab */}
      {activeTab === "notes" ? (
        <div className="flex-1 overflow-hidden">
          {loadingTier ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ProjectNotes
              projectId={projectId}
              userTier={userTier}
              initialNoteId={selectedNoteId}
              onNoteSelect={setSelectedNoteId}
              pinnedPapers={pinnedPapers.map((p) => ({
                id: p.id,
                title: p.title,
              }))}
              selectedPaperId={selectedPaper?.id}
              onSelectPaper={(id) => {
                const paper = papers.find((p) => p.id === id);
                if (paper) setSelectedPaper(paper);
              }}
              onUnpinPaper={(id) => handleTogglePin(id)}
              onPinPaper={(id) => handleTogglePin(id)}
              allPapers={papers.map((p) => ({ id: p.id, title: p.title }))}
              refreshTrigger={notesVersion}
            />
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
              {(hasActiveFilters || searchQuery.trim()) && (
                <span className="text-xs text-muted-foreground">
                  {searchFilteredPapers.length} of {papers.length} papers
                </span>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() => setShowZoteroImport(true)}
              >
                <Upload className="h-3 w-3" />
                Import
              </Button>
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
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs gap-1"
                    >
                      <ArrowUpDown className="h-3 w-3" />
                      {sortPreference === "least_read"
                        ? "Least read"
                        : sortPreference === "most_read"
                          ? "Most read"
                          : sortPreference === "newest"
                            ? "Newest"
                            : sortPreference === "oldest"
                              ? "Oldest"
                              : sortPreference === "most_cited"
                                ? "Most cited"
                                : "Least cited"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem
                      onClick={() => handleSortChange("least_read")}
                    >
                      {sortPreference === "least_read" && "✓ "}Least read
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleSortChange("most_read")}
                    >
                      {sortPreference === "most_read" && "✓ "}Most read
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleSortChange("newest")}
                    >
                      {sortPreference === "newest" && "✓ "}Newest first
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleSortChange("oldest")}
                    >
                      {sortPreference === "oldest" && "✓ "}Oldest first
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleSortChange("most_cited")}
                    >
                      {sortPreference === "most_cited" && "✓ "}Most cited
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleSortChange("least_cited")}
                    >
                      {sortPreference === "least_cited" && "✓ "}Least cited
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {(tags.length > 0 || uniqueVenues.length > 0) && !showGraph && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs gap-1"
                    >
                      <Filter className="h-3 w-3" />
                      {activeFilterCount > 0
                        ? `Filter (${activeFilterCount})`
                        : "Filter"}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="max-h-[300px] overflow-y-auto"
                  >
                    {hasActiveFilters && (
                      <>
                        <DropdownMenuItem
                          onClick={() => {
                            setFilterTagIds([]);
                            setFilterVenues([]);
                          }}
                        >
                          <X className="h-3 w-3 mr-2" />
                          Clear all filters
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {tags.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                          Tags
                        </div>
                        {tags.map((tag) => (
                          <DropdownMenuItem
                            key={tag.id}
                            onClick={() => toggleFilterTag(tag.id)}
                          >
                            <div
                              className="w-3 h-3 rounded-full mr-2 flex-shrink-0"
                              style={{ backgroundColor: tag.color }}
                            />
                            {filterTagIds.includes(tag.id) && "✓ "}
                            {tag.name}
                          </DropdownMenuItem>
                        ))}
                      </>
                    )}
                    {uniqueVenues.length > 0 && (
                      <>
                        {tags.length > 0 && <DropdownMenuSeparator />}
                        <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                          Venues
                        </div>
                        {uniqueVenues.map((venue) => (
                          <DropdownMenuItem
                            key={venue}
                            onClick={() => toggleFilterVenue(venue)}
                          >
                            {filterVenues.includes(venue) && "✓ "}
                            {venue}
                          </DropdownMenuItem>
                        ))}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() => setShowTagDialog(true)}
              >
                <Tag className="h-3 w-3" />
                Tags
              </Button>
              <PublishButton
                projectId={projectId}
                projectName={displayName || ""}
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
                    <DropdownMenuItem onClick={() => updateGraphFilterMode(1)}>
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
                    <DropdownMenuItem onClick={() => updateGraphFilterMode(2)}>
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
                    <DropdownMenuItem onClick={() => updateGraphFilterMode(3)}>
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

          {/* Search bar */}
          {!showGraph && papers.length > 0 && (
            <div className="relative mb-3">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search papers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 pl-8 pr-8 text-xs rounded-md border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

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
                papers={searchFilteredPapers}
                selectedPaperId={selectedPaper?.id || null}
                onSelectPaper={setSelectedPaper}
                onAddToProject={handleAddToProject}
                onAddToBookmarks={handleAddToBookmarks}
                onShare={handleShare}
                onDelete={handleDelete}
                deletingPaper={deletingPaper}
                hideProjectActions
                hideTimeRemaining
                workTagMap={workTagMap}
                allTags={tags.filter((t) => t.name !== SHOW_TAG_NAME)}
                onToggleTag={handleToggleTag}
                readingProgressMap={readingProgressMap}
                pinnedPaperIds={pinnedPaperIds}
                onTogglePin={handleTogglePin}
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
              try {
                localStorage.removeItem("paperswipe-last-visited-project");
              } catch {}
            }}
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back
          </Link>
          <div className="flex items-center gap-2">
            {isEditingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRename();
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  ref={nameInputRef}
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  onBlur={handleRename}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setIsEditingName(false);
                      setEditingName(displayName);
                    }
                  }}
                  className="text-xl font-bold bg-transparent border-b-2 border-primary outline-none px-0 py-0 w-48"
                />
                <button
                  type="submit"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Check className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <button
                onClick={() => {
                  if (!isDefault) {
                    setEditingName(displayName);
                    setIsEditingName(true);
                  }
                }}
                className="flex items-center gap-1.5 group"
                title={isDefault ? undefined : "Click to rename"}
              >
                <h1 className="text-xl font-bold">{displayName}</h1>
                {!isDefault && (
                  <Pencil className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </button>
            )}
            {isDefault && (
              <span className="text-xs text-muted-foreground">(Default)</span>
            )}
            <span className="text-sm text-muted-foreground">
              {papers.length} {papers.length === 1 ? "paper" : "papers"}
            </span>
          </div>
        </div>
        <>
          {/* Pinned paper tabs */}
          {pinnedPapersNotes && pinnedPapersNotes.length > 0 && (
            <div className="border-b pl-1 pt-1 flex items-end gap-0 overflow-hidden">
              {pinnedPapers.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onSelectPaper?.(p.id)}
                  className={`group relative flex items-center gap-1 px-2.5 py-1.5 border border-b-0 rounded-t text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedPaperId === p.id
                      ? "bg-background text-foreground border-border -mb-px z-10"
                      : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <span className="max-w-[25ch] truncate">{p.title}</span>
                  {onUnpinPaper && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnpinPaper(p.id);
                      }}
                      className={`ml-0.5 opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-black/10 ${
                        selectedPaperId === p.id ? "hover:bg-black/5 dark:hover:bg-white/10" : ""
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </span>
                  )}
                </button>
              ))}
              {/* Plus button to pin more papers */}
              {onPinPaper && allPapers && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors outline-none"
                      title="Pin a paper to notes"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="sr-only">Pin Paper</span>
                      <ChevronDown className="h-3.5 w-3.5 opacity-50" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-[320px] p-2" sideOffset={8}>
                    {(() => {
                      const pinnedIds = new Set(
                        pinnedPapers.map((pp) => pp.id),
                      );
                      const unpinnedPapers = allPapers.filter(
                        (ap) => !pinnedIds.has(ap.id),
                      );
                      
                      if (unpinnedPapers.length === 0) {
                        return (
                          <div className="px-3 py-4 text-sm text-center text-muted-foreground bg-muted/30 rounded-md border border-dashed">
                            All available papers are pinned to notes
                          </div>
                        );
                      }
                      
                      return (
                        <>
                          <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-2">
                             <Notebook className="h-3 w-3" />
                             Pin to Notes
                          </div>
                          <div className="max-h-[300px] overflow-y-auto space-y-1 custom-scrollbar pr-1">
                            {unpinnedPapers.map((ap) => (
                              <DropdownMenuItem
                                key={ap.id}
                                onClick={() => onPinPaper(ap.id)}
                                className="text-sm py-2.5 px-3 cursor-pointer rounded-md focus:bg-accent focus:text-accent-foreground data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                              >
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <span className="font-medium truncate leading-none">{ap.title}</span>
                                  {ap.authorships && ap.authorships.length > 0 && (
                                    <span className="text-xs text-muted-foreground truncate">
                                      {ap.authorships[0].author.display_name}
                                      {ap.authorships.length > 1 && ` +${ap.authorships.length - 1}`}
                                    </span>
                                  )}
                                </div>
                              </DropdownMenuItem>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </>

        <div className="flex items-center gap-2">
          {/* PDF visibility toggle */}
          <label
            className="flex items-center gap-2 cursor-pointer select-none"
            onClick={(e) => {
              e.preventDefault();
              togglePdf();
            }}
          >
            <span className="text-xs text-muted-foreground">Show PDF</span>
            <div className="relative inline-block w-9 h-5">
              <div
                className={`w-full h-full rounded-full transition-colors ${
                  showPdf
                    ? "bg-slate-500 dark:bg-slate-400"
                    : "bg-slate-200 dark:bg-slate-700"
                }`}
              ></div>
              <div
                className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white dark:bg-slate-200 rounded-full shadow-sm transition-transform ${
                  showPdf ? "translate-x-4" : "translate-x-0"
                }`}
              ></div>
            </div>
          </label>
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
                </div>

                <div className="flex items-center gap-2">
                  <PublishButton
                    projectId={projectId}
                    projectName={displayName || ""}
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
                      <DropdownMenuItem
                        onClick={() => updateGraphFilterMode(1)}
                      >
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
                      <DropdownMenuItem
                        onClick={() => updateGraphFilterMode(2)}
                      >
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
                      <DropdownMenuItem
                        onClick={() => updateGraphFilterMode(3)}
                      >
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
                      <DropdownMenuItem onClick={() => toggleTimeBasedLayout()}>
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
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <a
                              href={`https://arxiv.org/abs/${selectedPaper.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 text-xs font-medium bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                            >
                              View on arXiv
                            </a>
                          </div>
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

                          {/* References & Related Works */}
                          {(selectedPaper.referenced_works?.length > 0 ||
                            selectedPaper.related_works?.length > 0) && (
                            <PaperReferencesSection
                              referencedWorks={selectedPaper.referenced_works}
                              relatedWorks={selectedPaper.related_works}
                              projectId={projectId}
                              onPaperClick={(id) => {
                                const found = papers.find((p) => p.id === id);
                                if (found) setSelectedPaper(found);
                              }}
                              onAddToProject={handlePaperAdded}
                              compact
                            />
                          )}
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
                      <PdfViewerPool
                        activePaper={selectedPaper}
                        projectId={projectId}
                        enableAnnotations
                        showPdf={showPdf}
                        onPdfLoaded={handlePdfLoaded}
                        onNoPdf={handleNoPdf}
                        onPageChange={handlePageChange}
                        onActivePaperStatus={handleActivePaperStatus}
                        initialPageMap={Object.fromEntries(
                          Object.entries(readingProgressMap).map(([id, p]) => [id, p?.currentPage])
                        )}
                        projectPapers={papers}
                        projectName={displayName}
                        onNoteSaved={handleNoteSaved}
                      />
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
          ref={layoutRef}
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
              papers={searchFilteredPapers}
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
              workTagMap={workTagMap}
              allTags={tags.filter((t) => t.name !== SHOW_TAG_NAME)}
              onToggleTag={handleToggleTag}
              readingProgressMap={readingProgressMap}
              pinnedPaperIds={pinnedPaperIds}
              onTogglePin={handleTogglePin}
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

        <TagManagementDialog
          open={showTagDialog}
          onOpenChange={setShowTagDialog}
          tags={tags.filter((t) => t.name !== SHOW_TAG_NAME)}
          onCreateTag={createTag}
          onUpdateTag={updateTag}
          onDeleteTag={deleteTag}
          onReorder={reorderTags}
        />

        <ZoteroImportDialog
          open={showZoteroImport}
          onOpenChange={setShowZoteroImport}
          projectId={projectId}
          onImportComplete={() => window.location.reload()}
        />
      </div>
    </>
  );
}
