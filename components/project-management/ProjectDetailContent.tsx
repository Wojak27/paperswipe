"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
// NOTE: Do NOT use useSearchParams or router.replace here.
// Next.js 14.2+ patches history.replaceState and syncs URL changes with the router,
// which re-fetches the server component and causes infinite loops.
// We use History.prototype.replaceState to bypass this.
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from '@/components/ui/button';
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
  PanelLeftClose,
  Upload,
  ChevronDown,
  Tag,
  Filter,
  Search,
  Pencil,
  Check,
  Info,
  Plus,
  GitFork,
  GitBranch,
  Globe,
  BookOpen,
  Bot,
} from "lucide-react";
import PublishButton from "@/components/export-sharing/PublishButton";
import PublishReadingListDialog from "@/components/export-sharing/PublishReadingListDialog";
import { trackEvent } from "@/lib/clarity";
import ProjectGraphView from "./ProjectGraphView";
import ProjectTimeline from "./ProjectTimeline";
import { workKey } from "@/lib/projectTimeline";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NoPdfInfo, isCachedNoPdf } from "@/components/pdf-viewer/PaperPdfViewer";
import PdfViewerPool, {
  ActivePaperStatus,
  PdfViewerPoolHandle,
} from "@/components/pdf-viewer/PdfViewerPool";
import PdfLoadingSkeleton from "@/components/pdf-viewer/PdfLoadingSkeleton";
import PaperMetadataView from "@/components/paper-details/PaperMetadataView";
import PaperReferencesSection from "@/components/paper-details/PaperReferencesSection";
import { useLayoutPreference } from "@/hooks/useLayoutPreference";
import { usePdfVisibility } from "@/hooks/usePdfVisibility";
import { useProjectSelection } from "@/hooks/useProjectSelection";
import PaperList from "@/components/paper-details/PaperList";
import BookmarkDialog from "@/components/paper-details/BookmarkDialog";
import { useToast } from '@/components/ui/toast';
import { useQuotaStore } from "@/lib/store";
import SwappableResizableLayout, {
  type SwappableResizableLayoutHandle,
} from "@/components/navigation-layout/SwappableResizableLayout";
import ProjectNotes from "./ProjectNotes";
import ProjectAgent from "./ProjectAgent";
import ExportDropdown from "@/components/export-sharing/ExportDropdown";
import TagManagementDialog from "./TagManagementDialog";
import { useTags } from "@/hooks/useTags";
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { DBPaper } from "@/lib/papers";
import { UserSavedDBPaper } from "@/components/saved-papers/HotPapersList";
import ConfirmDeleteDialog from "@/components/shared-ui/ConfirmDeleteDialog";
import ZoteroImportDialog from "./ZoteroImportDialog";
import { useConsoleCache } from "@/lib/consoleCacheStore";

interface ProjectPaper extends DBPaper {
  added_at?: string;
}

// Special tag for "pinned" papers shown as tabs in the notes view
const SHOW_TAG_NAME = "__show__";
const SHOW_TAG_COLOR = "#6366f1";

type SortPreference =
  | "newest"
  | "oldest"
  | "most_cited"
  | "least_cited"
  | "most_read"
  | "least_read";

interface ProjectDetailContentProps {
  projectId: string;
  papers?: ProjectPaper[];
  projectName?: string;
  isDefault?: boolean;
  isPublic?: boolean;
  slug?: string | null;
  initialSortPreference?: SortPreference;
  initialTimeline?: boolean;
}

export default function ProjectDetailContent({
  projectId,
  papers: initialPapers,
  projectName,
  isDefault,
  isPublic,
  slug,
  initialSortPreference = "least_read",
  initialTimeline = false,
}: ProjectDetailContentProps) {
  // Project selection persistence
  const { saveSelection, getSavedPaperId } = useProjectSelection(projectId);
  const router = useRouter();

  // Cache for instant restoration on return visits
  const cachedDetail = useConsoleCache((s) => s.projectDetails[projectId]);
  const setProjectDetailCache = useConsoleCache((s) => s.setProjectDetail);
  const updateProjectDetailExtra = useConsoleCache((s) => s.updateProjectDetailExtra);

  // Transform server-provided papers (if any)
  const serverPapers: UserSavedDBPaper[] = (initialPapers ?? []).map((p) => ({
    ...p,
    saved_at: p.added_at || new Date().toISOString(),
  }));

  // Initialize from: server props → cache → empty (will fetch client-side)
  const [papers, setPapers] = useState<UserSavedDBPaper[]>(
    serverPapers.length > 0 ? serverPapers : (cachedDetail?.papers ?? []),
  );

  // Client-side paper fetch — fires when no server props and no cache
  useEffect(() => {
    // If server already provided papers, just cache them
    if (serverPapers.length > 0) {
      setProjectDetailCache(projectId, serverPapers);
      return;
    }
    // If cache already has data, skip the fetch
    if (cachedDetail?.papers && cachedDetail.papers.length > 0) return;
    // Fetch papers from API
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}/papers`);
        if (!res.ok || cancelled) return;
        const { papers: fetched } = await res.json();
        const transformed: UserSavedDBPaper[] = (fetched ?? []).map((p: ProjectPaper) => ({
          ...p,
          saved_at: p.added_at || new Date().toISOString(),
        }));
        if (!cancelled) {
          setPapers(transformed);
          setProjectDetailCache(projectId, transformed);
        }
      } catch (err) {
        console.error("Failed to fetch project papers:", err);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sortPreference, setSortPreference] = useState<SortPreference>(
    initialSortPreference,
  );
  const [displayName, setDisplayName] = useState(projectName || "");
  const [isEditingName, setIsEditingName] = useState(false);
  const [editingName, setEditingName] = useState(projectName || "");
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Reading progress state (restore from cache if available)
  const [readingProgressMap, setReadingProgressMap] = useState<
    Record<
      string,
      { maxPageReached: number; totalPages: number; currentPage: number }
    >
  >(cachedDetail?.readingProgress ?? {});
  const progressSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Stable key for paper IDs (used as dependency for reading progress fetch)
  const paperIdsKey = useMemo(() => papers.map((p) => p.id).sort().join(","), [papers]);

  // Fetch reading progress for all papers (skip if cached)
  useEffect(() => {
    if (papers.length === 0) return;
    // Skip fetch if we already have cached reading progress
    if (cachedDetail?.readingProgress && Object.keys(cachedDetail.readingProgress).length > 0) return;
    let cancelled = false;
    const fetchProgress = async () => {
      try {
        const workIds = papers.map((p) => p.id).join(",");
        const res = await fetch(
          `/api/reading-progress?workIds=${encodeURIComponent(workIds)}`,
        );
        if (!res.ok || cancelled) return;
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
        if (!cancelled) {
          setReadingProgressMap(map);
          updateProjectDetailExtra(projectId, { readingProgress: map });
        }
      } catch (err) {
        console.error("Failed to fetch reading progress:", err);
      }
    };
    fetchProgress();
    return () => { cancelled = true; };
  }, [paperIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
            const pctA2 = progA2
              ? progA2.maxPageReached / progA2.totalPages
              : 0;
            const pctB2 = progB2
              ? progB2.maxPageReached / progB2.totalPages
              : 0;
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
  } = useTags(workIds, {
    initialTags: cachedDetail?.tags,
    initialWorkTagMap: cachedDetail?.workTagMap,
  });
  // Sync tags & workTagMap to cache when they arrive from the network
  useEffect(() => {
    if (tags.length > 0) {
      updateProjectDetailExtra(projectId, { tags, workTagMap });
    }
  }, [tags, workTagMap]); // eslint-disable-line react-hooks/exhaustive-deps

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
    useState<UserSavedDBPaper | null>(papers[0] || null);

  // Memoized wrapper to save selection when paper changes — skeleton controlled by pool status
  const setSelectedPaper = useCallback(
    (paper: UserSavedDBPaper | null) => {
      setSelectedPaperState((prev) => {
        if (paper && paper.id !== prev?.id) {
          if (isCachedNoPdf(paper.id)) {
            // Paper is known to have no PDF — pre-set noPdfInfo to skip shimmer
            setNoPdfInfo({
              title: paper.title,
              locations: paper.locations,
              id: paper.id,
            });
            setShowSkeleton(true);
            setIsSkeletonHiding(false);
          } else {
            setNoPdfInfo(null);
          }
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
    } else if (status === "no-pdf") {
      setIsPdfLoading(false);
      setShowSkeleton(true);
      setIsSkeletonHiding(false);
    } else if (status === "loading") {
      setIsPdfLoading(true);
      setShowSkeleton(true);
      setIsSkeletonHiding(false);
    }
  }, []);

  const pdfPoolRef = useRef<PdfViewerPoolHandle>(null);

  const handleRetryPdf = useCallback(() => {
    setNoPdfInfo(null);
    setShowSkeleton(true);
    setIsPdfLoading(true);
    pdfPoolRef.current?.retryActivePaper();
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
      const urlPaper = papers.find((p) => p.id === fullId);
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
        const savedPaper = papers.find((p) => p.id === savedPaperId);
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

  // Handle PDF load complete - hide skeleton instantly (no slow fadeout)
  const handlePdfLoaded = useCallback(() => {
    setIsPdfLoading(false);
    setShowSkeleton(false);
    setIsSkeletonHiding(false);
  }, []);

  // Handle no PDF available - keep skeleton visible with message
  // Only set if the info matches the currently selected paper
  const handleNoPdf = useCallback((info: NoPdfInfo) => {
    setSelectedPaperState((currentPaper) => {
      if (currentPaper && currentPaper.id === info.id) {
        setIsPdfLoading(false);
        setNoPdfInfo(info);
        setShowSkeleton(true);
        setIsSkeletonHiding(false);
      }
      return currentPaper;
    });
  }, []);
  const [selectedExternalCitation, setSelectedExternalCitation] = useState<
    string | null
  >(null);
  const layoutRef = useRef<SwappableResizableLayoutHandle>(null);
  const [activeTab, setActiveTab] = useState<"papers" | "notes" | "graph" | "timeline" | "agent">(
    () => {
      if (initialTimeline) return "timeline";
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("tab") === "notes") return "notes";
        if (params.get("tab") === "agent") return "agent";
        if (params.get("view") === "graph") return "graph";
      }
      return "papers";
    },
  );
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("note") || null;
    }
    return null;
  });
  const [agentSessionId, setAgentSessionId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("session") || null;
    }
    return null;
  });
  // User tier comes from the global Zustand store (populated by Header on auth)
  const userTier = useQuotaStore((s) => s.subscriptionTier);
  const [notesVersion, setNotesVersion] = useState(0);

  // Silently sync URL params when tab, note, or agent session changes.
  // Uses History.prototype.replaceState to bypass Next.js router interception
  // which would re-fetch the server component and cause infinite loops.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    // Preserve the paper param if it exists
    const paperParam = params.get("paper");
    const next = new URLSearchParams();
    if (paperParam) next.set("paper", paperParam);

    if (activeTab === "notes") {
      next.set("tab", "notes");
      if (selectedNoteId) next.set("note", selectedNoteId);
    } else if (activeTab === "agent") {
      next.set("tab", "agent");
      if (agentSessionId) next.set("session", agentSessionId);
    } else if (activeTab === "graph" || activeTab === "timeline") {
      next.set("view", activeTab);
    }
    // papers tab: no extra params needed

    const qs = next.toString();
    const newUrl = qs
      ? `${window.location.pathname}?${qs}`
      : window.location.pathname;

    // Only update if actually changed to avoid unnecessary history entries
    if (newUrl !== `${window.location.pathname}${window.location.search}`) {
      History.prototype.replaceState.call(history, history.state, "", newUrl);
    }
  }, [activeTab, selectedNoteId, agentSessionId]);

  // Initialize showGraph from URL query parameter
  const [showGraph, setShowGraph] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("view") === "graph";
    }
    return false;
  });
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


  // (Citation extraction trigger removed — was a no-op)
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showZoteroImport, setShowZoteroImport] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [publishIsPublic, setPublishIsPublic] = useState(isPublic || false);
  const [publishSlug, setPublishSlug] = useState(slug || null);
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
    () => papers.length > 0,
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
      try {
        await pdfPoolRef.current?.uploadPdf(file);
        showToast({ message: "PDF uploaded successfully", type: "success" });
        setNoPdfInfo(null);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Upload failed";
        showToast({ message, type: "error" });
        throw error; // Re-throw so skeleton can show error state
      }
    },
    [showToast],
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

  // Handle publish/unpublish reading list
  const handlePublishChange = async (newIsPublic: boolean, readingListName?: string) => {
    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_public: newIsPublic,
          reading_list_name: readingListName,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
      }

      const { project } = await response.json();
      setPublishIsPublic(project.is_public);
      setPublishSlug(project.slug);

      showToast({
        message: newIsPublic
          ? "Reading list published successfully!"
          : "Reading list unpublished",
        type: "success",
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "Failed to update";
      showToast({ message: errorMessage, type: "error" });
      throw error;
    }
  };

  // Hard refresh: clear cache and refetch server data
  const clearProjectDetail = useConsoleCache((s) => s.clearProjectDetail);
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    clearProjectDetail(projectId);
    router.refresh();
    setTimeout(() => setRefreshing(false), 1500);
  }, [projectId, router, clearProjectDetail]);

  // Handle graph toggle with automatic citation extraction
  const handleGraphToggle = async () => {
    if (!showGraph) {
      // Switching to graph view
      setShowGraph(true);
      setActiveTab("graph");
    } else {
      // Switching back to list view
      setShowGraph(false);
      setActiveTab("papers");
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

        showToast({ message: "Paper removed from collection", type: "success" });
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
        showToast({ message: "Paper added to collection", type: "success" });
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
          message: errorData.error || "Failed to add to collection",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error adding paper to project:", error);
      showToast({ message: "Failed to add to collection", type: "error" });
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
            onViewMetadata={togglePdf}
            onRetry={handleRetryPdf}
          />
        )}
        <PdfViewerPool
          ref={pdfPoolRef}
          activePaper={selectedPaper}
          projectId={projectId}
          enableAnnotations
          showPdf={showPdf}
          onPdfLoaded={handlePdfLoaded}
          onNoPdf={handleNoPdf}
          onPageChange={handlePageChange}
          onActivePaperStatus={handleActivePaperStatus}
          initialPageMap={Object.fromEntries(
            Object.entries(readingProgressMap).map(([id, p]) => [
              id,
              p?.currentPage,
            ]),
          )}
        />
      </div>
    );
  }, [
    selectedPaper,
    projectId,
    papers,
    showPdf,
    showSkeleton,
    isSkeletonHiding,
    handlePdfLoaded,
    noPdfInfo,
    handleNoPdf,
    handleUploadPdf,
    togglePdf,
    handleRetryPdf,
    handlePageChange,
    handleActivePaperStatus,
    readingProgressMap,
  ]);

  const graphViewContent = useMemo(() => {
    if (extractingCitations) {
      return (
        <div className="flex items-center justify-center h-full">
          <div className="text-center max-w-md px-6">
            <div className="mb-4 flex justify-center">
              <Loader2 className="h-12 w-12 animate-spin text-primary" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Extracting Citations</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Analyzing your papers to discover referenced works and build the
              citation network...
            </p>
            <p className="text-xs text-muted-foreground">
              This may take a moment for the first time. Results will be cached
              for future use.
            </p>
          </div>
        </div>
      );
    }
    return (
      <ProjectGraphView
        projectId={projectId}
        papers={papers}
        selectedPaperId={selectedPaper?.id || selectedExternalCitation || null}
        filterMode={graphFilterMode}
        onNodeClick={(nodeId, isExternal) => {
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
    );
  }, [
    extractingCitations,
    projectId,
    papers,
    selectedPaper?.id,
    selectedExternalCitation,
    graphFilterMode,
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
    <div className="h-full flex flex-col overflow-hidden">
      {/* Tab bar - Zotero-style tabs */}
      <div className="flex items-end pl-1 pt-1 border-b">
        <button
          onClick={() => {
            if (activeTab === "graph") {
              setShowGraph(false);
              // Clear graph-specific selection state
              if (selectedExternalCitation) {
                setSelectedExternalCitation(null);
                // Restore a paper selection so the PDF viewer has something to show
                if (!selectedPaper && papers.length > 0) {
                  setSelectedPaper(papers[0]);
                }
              }
            }
            setActiveTab("papers");
          }}
          className={`relative px-3 py-1.5 text-xs font-medium border border-b-0 rounded-t transition-colors ${
            activeTab === "papers"
              ? "bg-background text-foreground border-border -mb-px z-10"
              : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
          }`}
        >
          Papers ({papers.length})
        </button>
        <button
          onClick={() => {
            if (activeTab === "graph") {
              setShowGraph(false);
              if (selectedExternalCitation) {
                setSelectedExternalCitation(null);
                if (!selectedPaper && papers.length > 0) {
                  setSelectedPaper(papers[0]);
                }
              }
            }
            setActiveTab("notes");
          }}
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
          onClick={() => {
            if (activeTab === "graph") {
              setShowGraph(false);
              setActiveTab("papers");
            } else {
              setShowGraph(true);
              setActiveTab("graph");
            }
          }}
          disabled={extractingCitations}
          className={`relative flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-b-0 rounded-t transition-colors ${
            activeTab === "graph"
              ? "bg-background text-foreground border-border -mb-px z-10"
              : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
          }`}
        >
          <GitFork className="h-3 w-3 rotate-90" />
          {extractingCitations ? "Loading..." : "Citation tree"}
        </button>
        <button
          onClick={() => {
            if (activeTab === "graph") {
              setShowGraph(false);
              if (selectedExternalCitation) {
                setSelectedExternalCitation(null);
                if (!selectedPaper && papers.length > 0) {
                  setSelectedPaper(papers[0]);
                }
              }
            }
            setActiveTab("agent");
          }}
          className={`relative flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-b-0 rounded-t transition-colors ${
            activeTab === "agent"
              ? "bg-background text-foreground border-border -mb-px z-10"
              : "bg-muted/40 text-muted-foreground border-transparent hover:bg-muted/60 hover:text-foreground"
          }`}
        >
          <Bot className="h-3 w-3" />
          Agent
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
        </div>
      ) : activeTab === "graph" ? (
        <>
          {/* Graph controls bar */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs gap-1"
                    disabled={extractingCitations}
                  >
                    <Filter className="h-3 w-3" />
                    {graphFilterMode === 1
                      ? "Papers Only"
                      : graphFilterMode === 2
                        ? "Connecting"
                        : "All Refs"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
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
                      <span>Collection Papers Only</span>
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
                </DropdownMenuContent>
              </DropdownMenu>
              {papers.length > 0 && (
                <ExportDropdown
                  projectId={projectId}
                  variant="ghost"
                  size="sm"
                />
              )}
            </div>
          </div>

          {/* Selected paper/citation metadata */}
          <div className="flex-1 overflow-y-auto">
            {selectedExternalCitation ? (
              <PaperMetadataView
                citationId={selectedExternalCitation}
                projectId={projectId}
                onPaperAdded={handlePaperAdded}
                onClose={() => setSelectedExternalCitation(null)}
              />
            ) : selectedPaper ? (
              <div className="p-3">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <h3 className="text-sm font-semibold leading-snug flex-1">
                    {selectedPaper.title}
                  </h3>
                  <button
                    onClick={() => setSelectedPaper(null)}
                    className="text-muted-foreground hover:text-foreground flex-shrink-0 mt-0.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {selectedPaper.authorships &&
                  selectedPaper.authorships.length > 0 && (
                    <p className="text-xs text-muted-foreground mb-1.5">
                      {selectedPaper.authorships
                        .map(
                          (a: { author?: { display_name?: string } }) =>
                            a.author?.display_name,
                        )
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  )}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {selectedPaper.publication_year && (
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded">
                      {selectedPaper.publication_year}
                    </span>
                  )}
                  {selectedPaper.primary_location?.source?.display_name && (
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded truncate max-w-[150px]">
                      {selectedPaper.primary_location.source.display_name}
                    </span>
                  )}
                  {selectedPaper.cited_by_count > 0 && (
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded">
                      {selectedPaper.cited_by_count} citations
                    </span>
                  )}
                </div>
                {selectedPaper.abstract && (
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {selectedPaper.abstract}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                <p className="text-sm">Click a node in the graph</p>
              </div>
            )}
          </div>
        </>
      ) : activeTab === "agent" ? (
        <div className="flex-1 min-h-0 overflow-hidden">
          <ProjectAgent
            projectId={projectId}
            userTier={userTier}
            papers={papers}
            projectName={displayName}
            onNoteSaved={handleNoteSaved}
            currentPaperId={selectedPaper?.id ?? null}
            initialSessionId={agentSessionId}
            onSessionChange={setAgentSessionId}
          />
        </div>
      ) : (
        <>
          {/* Integrated controls bar for papers tab */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <div className="flex items-center gap-2">
              {papers.length > 1 && (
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
              {(tags.length > 0 || uniqueVenues.length > 0) && (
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
              <span className="text-xs text-muted-foreground">
                {(hasActiveFilters || searchQuery.trim())
                  ? `${searchFilteredPapers.length} of ${papers.length}`
                  : papers.length}{" "}
                {papers.length === 1 ? "paper" : "papers"}
              </span>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setShowZoteroImport(true)}>
                  <Upload className="h-4 w-4 mr-2" />
                  Import from Zotero
                </DropdownMenuItem>
                {papers.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => handleExport("bibtex")}
                      disabled={exportingCitations !== null}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      {exportingCitations === "bibtex" ? "Exporting..." : "Export BibTeX"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleExport("ris")}
                      disabled={exportingCitations !== null}
                    >
                      <FileText className="h-4 w-4 mr-2" />
                      {exportingCitations === "ris" ? "Exporting..." : "Export RIS"}
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowTagDialog(true)}>
                  <Tag className="h-4 w-4 mr-2" />
                  Manage Tags
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setShowPublishDialog(true)}>
                  {publishIsPublic ? (
                    <>
                      <Globe className="h-4 w-4 mr-2" />
                      Public
                    </>
                  ) : (
                    <>
                      <BookOpen className="h-4 w-4 mr-2" />
                      Publish as Reading List
                    </>
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Search bar */}
          {papers.length > 0 && (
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
            {papers.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center px-4 py-12">
                <Upload className="h-10 w-10 text-muted-foreground/50 mb-3" />
                <p className="text-sm font-medium text-muted-foreground mb-1">
                  No papers yet
                </p>
                <p className="text-xs text-muted-foreground mb-4">
                  Import papers from Zotero or add them from your feed
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => setShowZoteroImport(true)}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import from Zotero
                </Button>
              </div>
            ) : (
              <PaperList
                papers={searchFilteredPapers}
                selectedPaperId={selectedPaper?.id || null}
                onSelectPaper={setSelectedPaper}
                onAddToProject={handleAddToProject}
                onAddToBookmarks={handleAddToBookmarks}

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-4 [overflow-wrap:anywhere]">
          <Link
            href="/console/projects"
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
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Refresh collection"
            >
              <RotateCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        <>
          {/* Pinned paper tabs */}
          {activeTab !== "timeline" && pinnedPapersNotes && pinnedPapersNotes.length > 0 && (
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
                        selectedPaperId === p.id
                          ? "hover:bg-black/5 dark:hover:bg-white/10"
                          : ""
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
                  <DropdownMenuContent
                    align="start"
                    className="w-[320px] p-2"
                    sideOffset={8}
                  >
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
                                  <span className="font-medium truncate leading-none">
                                    {ap.title}
                                  </span>
                                  {ap.authorships &&
                                    ap.authorships.length > 0 && (
                                      <span className="text-xs text-muted-foreground truncate">
                                        {ap.authorships[0].author.display_name}
                                        {ap.authorships.length > 1 &&
                                          ` +${ap.authorships.length - 1}`}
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

        <div className="ml-auto flex shrink-0 items-center gap-3">
          <button
            className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            aria-pressed={activeTab === "timeline"}
            onClick={() => {
              setShowGraph(false);
              setSelectedExternalCitation(null);
              setActiveTab(activeTab === "timeline" ? "papers" : "timeline");
            }}
          >
            <GitBranch size={16} />
            {activeTab === "timeline" ? "Back to papers" : "Timeline"}
          </button>
          {/* PDF visibility toggle */}
          {activeTab !== "timeline" && (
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
          )}
        </div>
      </div>
    </div>
  );

  if (activeTab === "timeline") {
    return (
      <>
        {headerContent}
        <ProjectTimeline
          key={projectId}
          projectId={projectId}
          papers={papers}
          onOpen={id => {
            const paper = papers.find(item => workKey(item.id) === id);
            if (!paper) return;
            setSelectedPaper(paper);
            setActiveTab("papers");
          }}
        />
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
          rightContent={
            activeTab === "graph" ? graphViewContent : pdfViewerContent
          }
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
          title="Remove from collection?"
          description="This paper will be removed from this collection. This action cannot be undone."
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

        <PublishReadingListDialog
          open={showPublishDialog}
          onClose={() => setShowPublishDialog(false)}
          projectId={projectId}
          projectName={displayName || ""}
          isPublic={publishIsPublic}
          slug={publishSlug}
          onPublishChange={handlePublishChange}
        />
      </div>
    </>
  );
}
