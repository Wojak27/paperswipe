"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import VerticalReel, { VerticalReelRef } from "./VerticalReel";
import AuthGateModal from "@/components/authentication/AuthGateModal";
import DetailSheet from "@/components/paper-details/DetailSheet";
import PaywallCard from "@/components/payments/PaywallCard";
import BookmarkDialog from "@/components/paper-details/BookmarkDialog";
import FeedModeToggle from "./FeedModeToggle";
import { DBPaper } from "@/lib/papers";
import { useAuthStore, useQuotaStore } from "@/lib/store";
import { useToast } from "@/components/ui/toast";
import { PDFCacheProvider } from "@/lib/pdfCache";
import PdfPrefetcher from "@/components/pdf-viewer/PdfPrefetcher";
import SourceFilter, { getPaperSource } from "./SourceFilter";
import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { Button } from '@/components/ui/button';
import { X, Bookmark, FileText, Info } from "lucide-react";
import { SwipeCardSkeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import Image from "next/image";
import { trackEvent, setTag } from "@/lib/clarity";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DeckProps {
  initialPapers: DBPaper[];
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  onLowPapers?: () => void;
  isExhausted?: boolean;
  totalCount?: number;
  onResetDeck?: () => void;
  onDeleteDeck?: () => void;
}

export default function Deck({ initialPapers, initialIndex = 0, onIndexChange, onLowPapers, isExhausted, totalCount, onResetDeck, onDeleteDeck }: DeckProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [papers, setPapers] = useState(initialPapers);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  // Track if we've done the initial index sync to prevent re-syncing on prop changes
  const hasInitializedIndexRef = useRef(false);

  // Update papers when initialPapers changes (for streaming loader)
  useEffect(() => {
    setPapers(initialPapers);
  }, [initialPapers]);

  // Update index only on mount or when deck changes (not on every prop change)
  // This prevents the index from resetting when papers array updates
  useEffect(() => {
    if (!hasInitializedIndexRef.current) {
      hasInitializedIndexRef.current = true;
      setCurrentIndex(initialIndex);
    }
  }, [initialIndex]);

  // Notify parent when index changes
  useEffect(() => {
    if (onIndexChange) {
      onIndexChange(currentIndex);
    }
  }, [currentIndex, onIndexChange]);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<DBPaper | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [paperToBookmark, setPaperToBookmark] = useState<DBPaper | null>(
    null
  );
  const [isLoadingPapers, setIsLoadingPapers] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [autoLoadPdf, setAutoLoadPdf] = useState(true);
  const [pendingNewDeckMode, setPendingNewDeckMode] = useState<FeedMode | null>(null);
  const reelRef = useRef<VerticalReelRef>(null);
  const [sourceFilter, setSourceFilter] = useState<Set<string>>(new Set());

  // Filter papers by selected sources (empty set = show all)
  const filteredPapers = useMemo(() => {
    if (sourceFilter.size === 0) return papers;
    return papers.filter(p => sourceFilter.has(getPaperSource(p)));
  }, [papers, sourceFilter]);

  // Load autoLoadPdf preference from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('autoLoadPdf');
    if (saved === 'false') {
      setAutoLoadPdf(false);
    }
  }, []);

  const handleAutoLoadPdfToggle = (enabled: boolean) => {
    setAutoLoadPdf(enabled);
    localStorage.setItem('autoLoadPdf', enabled.toString());
  };

  const { isAuthenticated } = useAuthStore();
  const { rightsUsed, rightsLimit, setQuota } = useQuotaStore();
  const { showToast } = useToast();
  const { mode: feedMode } = useFeedMode();
  const hasFetchedQuotaRef = useRef(false);
  const previousStreakRef = useRef<number>(0);

  // Confetti effect for streak milestones
  const triggerStreakConfetti = useCallback(() => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.9 }, // From bottom of screen
      colors: ["#FF6B35", "#FF8C42", "#FFA64D", "#FFB84D"], // Warm colors (orange gradient)
      ticks: 200,
      gravity: 1,
      decay: 0.94,
      startVelocity: 30,
    });
  }, []);

  // Make confetti function globally accessible for debug button
  useEffect(() => {
    (window as any).triggerStreakConfetti = triggerStreakConfetti;
    return () => {
      delete (window as any).triggerStreakConfetti;
    };
  }, [triggerStreakConfetti]);

  useEffect(() => {
    const controller = new AbortController();

    // Fetch quota only once on mount
    if (!hasFetchedQuotaRef.current) {
      hasFetchedQuotaRef.current = true;
      fetchQuota(controller.signal);
    }

    // Fetch initial streak to properly initialize previousStreakRef
    // This ensures confetti works correctly after page refresh
    const fetchInitialStreak = async () => {
      try {
        const response = await fetch('/api/streak', { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.ok) {
          const data = await response.json();
          if (data.streak?.current) {
            previousStreakRef.current = data.streak.current;
            console.log(`[Deck] Initialized previousStreakRef to ${data.streak.current}`);
          }
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        console.error('Error fetching initial streak:', error);
      }
    };
    fetchInitialStreak();

    // Check for pending hot action from localStorage
    const pendingHot = localStorage.getItem("pendingHot");
    if (pendingHot && isAuthenticated) {
      handleSwipe(pendingHot, "hot", undefined, true);
      localStorage.removeItem("pendingHot");
    }

    return () => {
      controller.abort();
    };
  }, [isAuthenticated]);

  // Notify parent when running low on papers (DeckLoader handles fetching)
  useEffect(() => {
    const remainingPapers = filteredPapers.length - currentIndex;
    if (remainingPapers < 3 && !isLoadingPapers && !showPaywall && onLowPapers) {
      onLowPapers();
    }
  }, [currentIndex, filteredPapers.length, isLoadingPapers, showPaywall, onLowPapers]);

  // Debug: Log papers changes
  useEffect(() => {
    console.log(
      `[Papers State Changed] Length: ${papers.length}, currentIndex: ${currentIndex}`
    );
    if (papers.length > 0) {
      console.log(`[Papers State Changed] First paper: ${papers[0]?.title}`);
      console.log(
        `[Papers State Changed] Current paper: ${filteredPapers[currentIndex]?.title}`
      );
    }
  }, [papers]);

  // Track when deck is exhausted
  useEffect(() => {
    if (!showPaywall && currentIndex >= filteredPapers.length && filteredPapers.length > 0) {
      trackEvent('deck_exhausted');
    }
  }, [currentIndex, filteredPapers.length, showPaywall]);

  const canInteract = currentIndex < filteredPapers.length && !showPaywall;

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts when typing in input fields
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      // Don't trigger if modals are open
      if (showAuthModal || showDetail || showBookmarkDialog || showPaywall) {
        // Allow Escape to close modals
        if (e.key === "Escape") {
          setShowAuthModal(false);
          setShowDetail(false);
          setShowBookmarkDialog(false);
        }
        return;
      }

      const currentPaper = filteredPapers[currentIndex];
      if (!currentPaper || !canInteract) return;

      switch (e.key.toLowerCase()) {
        case "x":
        case "arrowup":
          e.preventDefault();
          handleSkip();
          break;
        case "arrowdown":
          e.preventDefault();
          reelRef.current?.goToPrev();
          break;
        case "s":
          e.preventDefault();
          handleBookmark();
          break;
        case "i":
        case "arrowright":
          e.preventDefault();
          handleHot();
          break;
        case " ":
          e.preventDefault();
          // Open paper in new tab
          window.open(currentPaper.best_oa_location?.pdf_url || '', "_blank");
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentIndex,
    filteredPapers,
    canInteract,
    showAuthModal,
    showDetail,
    showBookmarkDialog,
    showPaywall,
  ]);

  const fetchQuota = async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/quota", { signal });
      if (signal?.aborted) return;
      const data = await response.json();
      setQuota(data.rights_used, data.bookmarks_used, data.subscription_tier);
      setTag('subscription_tier', data.subscription_tier || 'free');
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("Error fetching quota:", error);
    }
  };


  const handleSwipe = useCallback(
    async (
      paperId: string,
      action: "hot" | "skip" | "bookmark",
      paper?: DBPaper,
      skipAuth = false
    ) => {
      // Skip actions should still be tracked to avoid showing the same paper
      if (!isAuthenticated && !skipAuth) {
        // Anonymous user: save to localStorage and show auth modal
        if (action === "hot") {
          localStorage.setItem("pendingHot", paperId);
          showToast({
            message: "Saved locally — sign in to keep",
            type: "info",
          });
          setShowAuthModal(true);
          trackEvent('auth_modal_opened');
        }
        return;
      }

      // Make API call
      try {
        const response = await fetch("/api/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paperId, action, paper }),
        });

        if (response.status === 402) {
          // Quota exceeded
          const data = await response.json();
          if (data.reason === "quota") {
            trackEvent('quota_exceeded');
            setShowPaywall(true);
            trackEvent('paywall_shown');
            showToast({
              message: `You've hit your ${
                action === "hot" ? "review" : "bookmark"
              } limit for today`,
              type: "error",
            });
          }
          return;
        }

        if (response.ok) {
          const data = await response.json();
          setQuota(
            data.quota.rights_used,
            data.quota.bookmarks_used,
            data.quota.subscription_tier
          );

          // Dispatch streak update event
          if (data.streak) {
            // Check if streak increased (user added a day to their streak)
            // API returns { current, longest, total } format
            const newStreak = data.streak.current;
            const previousStreak = previousStreakRef.current;

            if (newStreak > previousStreak && previousStreak > 0) {
              // Streak increased! Trigger confetti
              triggerStreakConfetti();
              trackEvent('streak_milestone');
            }

            // Update previous streak
            previousStreakRef.current = newStreak;

            window.dispatchEvent(
              new CustomEvent("streak-updated", {
                detail: { streak: data.streak },
              })
            );
          }

          // Dispatch hot-count increment event for Header
          if (action === "hot") {
            trackEvent('swipe_hot');
            window.dispatchEvent(new Event("hot-interaction-success"));
          }

          if (action !== "skip") {
            showToast({
              message: action === "hot" ? "Added to Review" : "Bookmarked",
              type: "success",
            });
          }
        }
      } catch (error) {
        console.error("Error saving interaction:", error);
        showToast({ message: "Failed to save", type: "error" });
      }
    },
    [isAuthenticated, setQuota, showToast]
  );

  const handleSkip = () => {
    if (currentIndex < filteredPapers.length) {
      trackEvent('swipe_skip');
      handleSwipe(filteredPapers[currentIndex].id, "skip", filteredPapers[currentIndex]);
      const newIndex = currentIndex + 1;
      setCurrentIndex(newIndex);
      reelRef.current?.skipToNext();
      if (filteredPapers.length - newIndex <= 5 && onLowPapers) {
        onLowPapers();
      }
    }
  };

  const handleHot = () => {
    if (currentIndex < filteredPapers.length) {
      handleSwipe(filteredPapers[currentIndex].id, "hot", filteredPapers[currentIndex]);
      const newIndex = currentIndex + 1;
      setCurrentIndex(newIndex);
      reelRef.current?.skipToNext();
      if (filteredPapers.length - newIndex <= 5 && onLowPapers) {
        onLowPapers();
      }
    }
  };

  // Called by VerticalReel when user scrolls to a different card
  const handleReelIndexChange = useCallback((newIndex: number) => {
    if (newIndex > currentIndex) {
      // Moving forward = skip
      handleSwipe(filteredPapers[currentIndex].id, "skip", filteredPapers[currentIndex]);
      if (filteredPapers.length - newIndex <= 5 && onLowPapers) {
        onLowPapers();
      }
    }
    // Going back doesn't trigger any API action
    setCurrentIndex(newIndex);
  }, [currentIndex, filteredPapers, handleSwipe, onLowPapers]);

  const handleBookmark = () => {
    if (currentIndex < filteredPapers.length) {
      const paper = filteredPapers[currentIndex];

      // Check if authenticated
      if (!isAuthenticated) {
        setShowAuthModal(true);
        trackEvent('auth_modal_opened');
        return;
      }

      // Show project picker dialog
      setPaperToBookmark(paper);
      setShowBookmarkDialog(true);
    }
  };

  const handleBookmarkConfirm = async (projectId: string | null) => {
    if (!paperToBookmark) return;

    try {
      // First save the bookmark interaction
      await handleSwipe(paperToBookmark.id, "bookmark", paperToBookmark);

      // If projectId is provided, also add to the project
      if (projectId) {
        const response = await fetch(`/api/projects/${projectId}/papers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paperId: paperToBookmark.id,
            paper: paperToBookmark,
          }),
        });

        if (response.ok) {
          trackEvent('swipe_bookmark');
          // Advance to next card
          setCurrentIndex((prev) => prev + 1);

          showToast({
            message: "Paper saved to project",
            type: "success",
          });
        } else {
          // Handle error responses
          const errorData = await response
            .json()
            .catch(() => ({ error: "Unknown error" }));
          console.error("Failed to save paper to project:", errorData);
          showToast({
            message: errorData.error || "Failed to save to project",
            type: "error",
          });
        }
      } else {
        // Just bookmark without project
        setCurrentIndex((prev) => prev + 1);
        showToast({
          message: "Paper bookmarked",
          type: "success",
        });
      }
    } catch (error) {
      console.error("Error bookmarking paper:", error);
      showToast({ message: "Failed to bookmark paper", type: "error" });
    }
  };

  const handleDetailOpen = (paper: DBPaper) => {
    setSelectedPaper(paper);
    setShowDetail(true);
  };

  const handleFeedModeChange = async (newMode: FeedMode) => {
    trackEvent('feed_mode_changed');
    setTag('feed_mode', newMode);
    console.log(`[Deck] Switching feed mode to: ${newMode}`);

    // Get current URL parameters
    const queries = searchParams.get("queries");
    const query = searchParams.get("query");
    const tab = searchParams.get("tab");
    
    // Get structured parameters
    const authors = searchParams.get("authors");
    const topics = searchParams.get("topics");
    const works = searchParams.get("works");
    const keywords = searchParams.get("keywords");

    // Save mode preference for this tab
    if (tab) {
      try {
        const modes = JSON.parse(localStorage.getItem('tab-modes') || '{}');
        modes[tab] = newMode;
        localStorage.setItem('tab-modes', JSON.stringify(modes));
      } catch (error) {
        console.error('Error saving tab mode:', error);
      }

      // Persist to database for cross-device sync
      fetch(`/api/decks/${tab}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feed_mode: newMode }),
      }).catch((err) => console.error('[Deck] Error saving feed_mode to DB:', err));
    }

    // Build new URL with updated mode
    const params = new URLSearchParams();
    if (queries) params.set("queries", queries);
    if (query) params.set("query", query);
    if (tab) params.set("tab", tab);
    
    // Preserve structured parameters
    if (authors) params.set("authors", authors);
    if (topics) params.set("topics", topics);
    if (works) params.set("works", works);
    if (keywords) params.set("keywords", keywords);
    
    params.set("mode", newMode);

    // If switching to related/references, add seed param
    if (newMode === 'related' || newMode === 'references') {
       if (filteredPapers[currentIndex]) {
         params.set("seed", filteredPapers[currentIndex].id);
         console.log(`[Deck] Setting seed to ${filteredPapers[currentIndex].id} for ${newMode} mode`);
       }
    } else {
       // Clear seed if switching back to normal modes
       params.delete("seed");
    }

    // Navigate to update the URL and trigger a re-fetch with the new sortBy
    router.push(`/console/deck?${params.toString()}`);

    let modeLabel = "newest papers";
    if (newMode === 'relevant') modeLabel = "most cited papers";
    if (newMode === 'related') modeLabel = "related papers";
    if (newMode === 'references') modeLabel = "referenced papers";

    showToast({
      message: `Switched to ${modeLabel}`,
      type: "success",
    });
  };

  // Helper to extract short OpenAlex ID from full URL (lowercase for API filters)
  // e.g. "https://openalex.org/W4405425569" → "w4405425569"
  const toShortId = (id: string) => id.replace('https://openalex.org/', '').toLowerCase();

  const handleCreateNewDeck = async (newMode: FeedMode) => {
    // For paper-relative modes, show confirmation modal first
    if (newMode === 'related' || newMode === 'references' || newMode === 'relevant') {
      if (!filteredPapers[currentIndex]) {
        showToast({ message: "No paper selected", type: "error" });
        return;
      }
      setPendingNewDeckMode(newMode);
      return;
    }

    // For non-paper-relative modes (new, citations), proceed directly
    await createNewDeck(newMode);
  };

  const createNewDeck = async (newMode: FeedMode) => {
    console.log(`[Deck] Creating new deck with mode: ${newMode}`);

    // Get current deck's tab ID and queries
    const tab = searchParams.get("tab");
    const queriesParam = searchParams.get("queries");
    let queries: string[] = [];
    if (queriesParam) {
      try {
        queries = JSON.parse(queriesParam);
      } catch {
        queries = [];
      }
    }

    // For related/references/relevant modes, use the current paper as the seed
    if (newMode === 'related' || newMode === 'references' || newMode === 'relevant') {
      if (filteredPapers[currentIndex]) {
        const seedPaperId = toShortId(filteredPapers[currentIndex].id);
        // Create query based on the current paper
        // related_to: finds similar papers (used for both 'related' and 'relevant')
        // cited_by: finds papers that this paper references (its citations)
        const filterType = newMode === 'references' ? 'cited_by' : 'related_to';
        queries = [`${filterType}:${seedPaperId}`];
      }
    }

    if (queries.length === 0) {
      showToast({
        message: "No queries to create deck from",
        type: "error",
      });
      return;
    }

    // Check if a deck with the same queries + feed_mode already exists
    try {
      const decksRes = await fetch("/api/decks");
      if (decksRes.ok) {
        const { decks: existingDecks } = await decksRes.json();
        if (existingDecks && existingDecks.length > 0) {
          const normalizeQueries = (q: string[]) =>
            [...q].sort().map(s => s.trim().toLowerCase()).join('|');
          const targetNorm = normalizeQueries(queries);
          const match = existingDecks.find(
            (d: any) =>
              d.id !== 'new-deck' &&
              normalizeQueries(d.queries || []) === targetNorm &&
              (d.feed_mode || 'new') === newMode
          );
          if (match) {
            console.log(`[Deck] Found existing deck with same queries + mode: ${match.name}`);
            const params = new URLSearchParams();
            params.set('tab', match.id);
            params.set('queries', JSON.stringify(match.queries || queries));
            params.set('mode', newMode);
            router.push(`/console/deck?${params.toString()}`);
            return;
          }
        }
      }
    } catch {
      // Continue to create a new deck if lookup fails
    }

    // Generate deck name based on mode and context
    let deckName = "New Deck";
    const currentPaper = filteredPapers[currentIndex];

    if (newMode === 'related' || newMode === 'references' || newMode === 'relevant') {
      // For related/references/relevant, use the seed paper's title (truncated)
      if (currentPaper?.title) {
        const shortTitle = currentPaper.title.length > 30
          ? currentPaper.title.substring(0, 30) + '...'
          : currentPaper.title;
        const modeLabel = newMode === 'references' ? 'Refs of' : 'Related to';
        deckName = `${modeLabel} "${shortTitle}"`;
      } else {
        deckName = newMode === 'references' ? 'References' : 'Related Papers';
      }
    } else if (tab) {
      // For sorting modes (new/relevant/citations), reuse the current deck's name.
      // The tab icon will change based on feed_mode — no need to rename.
      try {
        const deckRes = await fetch(`/api/decks/${tab}`);
        if (deckRes.ok) {
          const { deck: currentDeck } = await deckRes.json();
          if (currentDeck?.name) {
            deckName = currentDeck.name;
          }
        }
      } catch {
        // Fall through to default name
      }
    }

    try {
      const response = await fetch("/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: deckName,
          queries,
          feed_mode: newMode,
        }),
      });

      if (response.ok) {
        const { deck } = await response.json();

        // Save mode preference for the new deck
        try {
          const modes = JSON.parse(localStorage.getItem('tab-modes') || '{}');
          modes[deck.id] = newMode;
          localStorage.setItem('tab-modes', JSON.stringify(modes));
        } catch (error) {
          console.error('Error saving tab mode:', error);
        }

        // Navigate to new deck
        const params = new URLSearchParams();
        params.set('tab', deck.id);
        params.set('queries', JSON.stringify(queries));
        params.set('mode', newMode);

        // Add seed if needed for related/references/relevant
        if ((newMode === 'related' || newMode === 'references' || newMode === 'relevant') && filteredPapers[currentIndex]) {
          params.set('seed', filteredPapers[currentIndex].id);
        }

        router.push(`/console/deck?${params.toString()}`);

        showToast({
          message: `Created new deck: ${deckName}`,
          type: "success",
        });
      } else if (response.status === 403) {
        const { error } = await response.json();
        showToast({
          message: error || "Deck limit reached. Upgrade to Pro for unlimited decks.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error creating deck:", error);
      showToast({
        message: "Failed to create deck",
        type: "error",
      });
    }
  };

  return (
    <PDFCacheProvider>
      <PdfPrefetcher papers={filteredPapers} currentIndex={currentIndex} enabled={autoLoadPdf} />

      {/* Main Flex Column Layout - A, B, C stacked vertically */}
      <div className="flex flex-col h-full overflow-hidden">
        {/* Component A: Feed Mode Toggle and Categories */}
        <div className="flex-shrink-0 bg-background border-b border-border">
          <div className="w-full max-w-2xl mx-auto py-3 px-2 sm:px-4 flex flex-row lg:flex-col justify-between lg:justify-normal items-center gap-3">
            <div className="flex items-center gap-2 sm:gap-4">
              <FeedModeToggle
                onModeChange={handleFeedModeChange}
                onCreateNewDeck={handleCreateNewDeck}
                currentPaperId={filteredPapers[currentIndex]?.id}
              />
              <SourceFilter
                papers={papers}
                selectedSources={sourceFilter}
                onSourcesChange={(sources) => {
                  setSourceFilter(sources);
                  setCurrentIndex(0);
                }}
              />
              <span className="text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                {currentIndex + 1} / {sourceFilter.size > 0 ? filteredPapers.length : (totalCount || papers.length)}
              </span>

              {/* Active query display */}
              {(() => {
                const queries = searchParams.get("queries");
                const keywords = searchParams.get("keywords");
                const mode = searchParams.get("mode");
                const label = queries
                  ? (() => { try { return JSON.parse(queries).join(", "); } catch { return queries; } })()
                  : keywords || "";
                return label ? (
                  <span className="text-[10px] text-muted-foreground/60 truncate max-w-[120px] sm:max-w-[200px] hidden sm:inline" title={`Query: ${label} | Mode: ${mode || 'new'}`}>
                    {label}
                  </span>
                ) : null;
              })()}

              {/* Auto-load PDF Toggle */}
              <TooltipProvider delayDuration={300}>
                <div className="flex items-center gap-1">
                  <label
                    className="flex items-center gap-1.5 sm:gap-2 cursor-pointer select-none"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileText className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
                    <span className="text-xs text-muted-foreground hidden sm:inline">Always Load Preview</span>
                    <div
                      className="relative inline-block w-9 h-5"
                      onClick={() => handleAutoLoadPdfToggle(!autoLoadPdf)}
                    >
                      <div
                        className={`w-full h-full rounded-full transition-colors ${
                          autoLoadPdf ? 'bg-slate-500 dark:bg-slate-400' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      ></div>
                      <div
                        className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white dark:bg-slate-200 rounded-full shadow-sm transition-transform ${
                          autoLoadPdf ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      ></div>
                    </div>
                  </label>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        className="p-1 text-muted-foreground hover:text-foreground transition-colors hidden sm:inline-flex"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-[200px] text-center">
                      <p className="text-xs">
                        Controls whether PDF previews load automatically. Change this globally in Settings.
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </div>
              </TooltipProvider>
            </div>
          </div>
        </div>

        {/* Component B: Vertical Reel */}
        <div className="flex-1 overflow-hidden relative">
          {isLoadingPapers && (
            <div className="absolute inset-0 z-50 flex items-center justify-center px-2 sm:px-4 py-4">
              <div className="relative w-full h-full max-w-3xl">
                <SwipeCardSkeleton />
              </div>
            </div>
          )}

          {showPaywall && <PaywallCard />}

          {!showPaywall && currentIndex < filteredPapers.length ? (
            <VerticalReel
              ref={reelRef}
              key={`deck-${feedMode}`}
              papers={filteredPapers}
              currentIndex={currentIndex}
              onIndexChange={handleReelIndexChange}
              onDetail={handleDetailOpen}
              autoLoadPdf={autoLoadPdf}
            />
          ) : !showPaywall ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center text-muted-foreground space-y-4">
                {isExhausted ? (
                  <>
                    <p className="text-lg font-medium">You've reached the end of this deck</p>
                    <p className="text-sm">No more papers match your queries.</p>
                    <div className="flex flex-col gap-3 mt-6 max-w-xs mx-auto">
                      {onResetDeck && (
                        <button
                          onClick={onResetDeck}
                          className="px-4 py-2.5 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-colors"
                        >
                          Start from scratch
                        </button>
                      )}
                      {onDeleteDeck && (
                        <button
                          onClick={onDeleteDeck}
                          className="px-4 py-2.5 border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 rounded-lg font-medium hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                        >
                          Remove deck
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-lg">No more papers</p>
                    <p className="text-sm mt-2">Come back tomorrow for fresh picks</p>
                  </>
                )}
              </div>
            </div>
          ) : null}

          {/* Floating action buttons - TikTok style */}
          {canInteract && (
            <>
              {/* Mobile: vertical column on right side */}
              <div className="absolute right-3 bottom-6 z-40 flex flex-col items-center gap-3 lg:hidden">
                <button
                  onClick={handleHot}
                  className="flex flex-col items-center gap-1 group"
                >
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-slate-800 to-slate-700 flex items-center justify-center shadow-lg active:scale-90 transition-transform">
                    <Image src="/hot-paper-icon.ico" alt="Interested" width={24} height={24} className="brightness-0 invert" />
                  </div>
                  <span className="text-[10px] font-bold text-foreground/70">REVIEW</span>
                </button>

                <button
                  onClick={handleBookmark}
                  className="flex flex-col items-center gap-1 group"
                >
                  <div className="w-12 h-12 rounded-full bg-background/90 border border-border flex items-center justify-center shadow-lg backdrop-blur-sm active:scale-90 transition-transform">
                    <Bookmark className="h-6 w-6 text-blue-500" />
                  </div>
                  <span className="text-[10px] font-bold text-foreground/70">SAVE</span>
                </button>

                <button
                  onClick={handleSkip}
                  className="flex flex-col items-center gap-1 group"
                >
                  <div className="w-12 h-12 rounded-full bg-background/90 border border-border flex items-center justify-center shadow-lg backdrop-blur-sm active:scale-90 transition-transform">
                    <X className="h-6 w-6 text-red-500" />
                  </div>
                  <span className="text-[10px] font-bold text-foreground/70">SKIP</span>
                </button>
              </div>

              {/* Desktop: horizontal bar at bottom */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 hidden lg:block">
                <div className="bg-background/95 backdrop-blur-sm border border-border rounded-2xl shadow-2xl p-3">
                  <div className="flex items-stretch justify-center gap-3">
                    <Button
                      variant="outline"
                      className="group flex flex-col items-center justify-center gap-1.5 h-16 w-24 border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 dark:hover:bg-red-950/30 transition-all rounded-xl"
                      onClick={handleSkip}
                    >
                      <X className="h-6 w-6 transition-transform group-hover:rotate-90 group-hover:scale-110" />
                      <span className="font-bold text-[10px] uppercase tracking-wide">SKIP</span>
                    </Button>

                    <Button
                      variant="outline"
                      className="flex flex-col items-center justify-center gap-1.5 h-16 w-24 border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 dark:hover:bg-blue-950/30 transition-all rounded-xl"
                      onClick={handleBookmark}
                    >
                      <Bookmark className="h-6 w-6" />
                      <span className="font-bold text-[10px] uppercase tracking-wide">SAVE</span>
                    </Button>

                    <Button
                      variant="default"
                      className="group flex flex-col items-center justify-center gap-1.5 h-16 w-24 bg-gradient-to-br from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 dark:from-slate-700 dark:to-slate-600 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
                      onClick={handleHot}
                    >
                      <Image
                        src="/hot-paper-icon.ico"
                        alt="Interested"
                        width={24}
                        height={24}
                        className="brightness-0 invert transition-transform group-hover:scale-125 group-hover:rotate-12"
                      />
                      <span className="font-bold text-[10px] uppercase tracking-wide">REVIEW</span>
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />

      {paperToBookmark && (
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleBookmarkConfirm}
          paperTitle={paperToBookmark.title}
        />
      )}

      {selectedPaper && (
        <DetailSheet
          paper={selectedPaper}
          open={showDetail}
          onClose={() => setShowDetail(false)}
        />
      )}

      {/* Confirmation modal for creating paper-relative deck */}
      <AlertDialog open={!!pendingNewDeckMode} onOpenChange={(open) => { if (!open) setPendingNewDeckMode(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create new deck?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingNewDeckMode === 'references'
                ? 'This will create a new deck with papers referenced by:'
                : 'This will create a new deck with papers related to:'}
              <span className="block mt-2 font-medium text-foreground">
                {filteredPapers[currentIndex]?.title
                  ? `"${filteredPapers[currentIndex].title.length > 80
                      ? filteredPapers[currentIndex].title.substring(0, 80) + '...'
                      : filteredPapers[currentIndex].title}"`
                  : 'the current paper'}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (pendingNewDeckMode) {
                createNewDeck(pendingNewDeckMode);
              }
              setPendingNewDeckMode(null);
            }}>
              Create deck
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PDFCacheProvider>
  );
}
