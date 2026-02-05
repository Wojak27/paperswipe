"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import SimpleSwipeCard, { SimpleSwipeCardRef } from "./SimpleSwipeCard";
import SwipeCard from "./SwipeCard";
import AuthGateModal from "./AuthGateModal";
import DetailSheet from "./DetailSheet";
import PaywallCard from "./PaywallCard";
import BookmarkDialog from "./BookmarkDialog";
import FeedModeToggle from "./FeedModeToggle";
import { DBPaper } from "@/lib/papers";
import { useAuthStore, useQuotaStore } from "@/lib/store";
import { useToast } from "@/components/ui/toast";
import { PDFCacheProvider } from "@/lib/pdfCache";
import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { Button } from "./ui/button";
import { Filter, X, Bookmark, FileText, Info } from "lucide-react";
import { SwipeCardSkeleton } from "./ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import Image from "next/image";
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

  // On-demand enrichment: fetch full metadata when current/nearby papers are missing abstract or authorships
  const enrichingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    // Enrich current paper + next 2 (prefetch)
    const indicesToEnrich = [currentIndex, currentIndex + 1, currentIndex + 2];
    for (const idx of indicesToEnrich) {
      const paper = papers[idx];
      if (!paper) continue;

      const needsAbstract = !paper.abstract || paper.abstract.trim().length < 30;
      const needsAuthors = !paper.authorships || paper.authorships.length === 0;
      if (!needsAbstract && !needsAuthors) continue;
      if (enrichingRef.current.has(paper.id)) continue;

      enrichingRef.current.add(paper.id);

      fetch(`/api/paper/${encodeURIComponent(paper.id)}`)
        .then(res => res.ok ? res.json() : null)
        .then(enriched => {
          if (!enriched) return;
          setPapers(prev => prev.map(p =>
            p.id === paper.id ? { ...p, ...enriched } : p
          ));
        })
        .catch(() => {})
        .finally(() => {
          // Allow retry after 60s in case it was a transient failure
          setTimeout(() => enrichingRef.current.delete(paper.id), 60000);
        });
    }
  }, [currentIndex, papers]);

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
  const [scrollLocked, setScrollLocked] = useState(false);
  const [autoLoadPdf, setAutoLoadPdf] = useState(true);
  const [pendingNewDeckMode, setPendingNewDeckMode] = useState<FeedMode | null>(null);
  const cardRef = useRef<SimpleSwipeCardRef>(null);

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
      colors: ["#FF6B35", "#FF8C42", "#FFA64D", "#FFB84D"], // Flame colors (orange/red gradient)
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
    const remainingPapers = papers.length - currentIndex;
    if (remainingPapers < 3 && !isLoadingPapers && !showPaywall && onLowPapers) {
      onLowPapers();
    }
  }, [currentIndex, papers.length, isLoadingPapers, showPaywall, onLowPapers]);

  // Debug: Log papers changes
  useEffect(() => {
    console.log(
      `[Papers State Changed] Length: ${papers.length}, currentIndex: ${currentIndex}`
    );
    if (papers.length > 0) {
      console.log(`[Papers State Changed] First paper: ${papers[0]?.title}`);
      console.log(
        `[Papers State Changed] Current paper: ${papers[currentIndex]?.title}`
      );
    }
  }, [papers]);

  // Reset scroll lock when card changes
  useEffect(() => {
    setScrollLocked(false);
  }, [currentIndex]);

  const canInteract = currentIndex < papers.length && !showPaywall;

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

      const currentPaper = papers[currentIndex];
      if (!currentPaper || !canInteract) return;

      switch (e.key.toLowerCase()) {
        case "x":
        case "arrowleft":
          e.preventDefault();
          handleSkip();
          break;
        case "s":
        case "arrowdown":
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
    papers,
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
            setShowPaywall(true);
            showToast({
              message: `You've hit your ${
                action === "hot" ? "hot" : "bookmark"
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
            window.dispatchEvent(new Event("hot-interaction-success"));
          }

          if (action !== "skip") {
            showToast({
              message: action === "hot" ? "Added to Hot" : "Bookmarked",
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
    if (currentIndex < papers.length) {
      // Trigger animation - handleSwipe and setCurrentIndex will be called by the card's onSwipeLeft callback
      cardRef.current?.swipeLeft();
    }
  };

  const handleHot = () => {
    if (currentIndex < papers.length) {
      // Trigger animation - handleSwipe and setCurrentIndex will be called by the card's onSwipeRight callback
      cardRef.current?.swipeRight();
    }
  };

  const handleBookmark = () => {
    if (currentIndex < papers.length) {
      const paper = papers[currentIndex];

      // Check if authenticated
      if (!isAuthenticated) {
        setShowAuthModal(true);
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
       if (papers[currentIndex]) {
         params.set("seed", papers[currentIndex].id);
         console.log(`[Deck] Setting seed to ${papers[currentIndex].id} for ${newMode} mode`);
       }
    } else {
       // Clear seed if switching back to normal modes
       params.delete("seed");
    }

    // Navigate to update the URL and trigger a re-fetch with the new sortBy
    router.push(`/deck?${params.toString()}`);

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
      if (!papers[currentIndex]) {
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
      if (papers[currentIndex]) {
        const seedPaperId = toShortId(papers[currentIndex].id);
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
            router.push(`/deck?${params.toString()}`);
            return;
          }
        }
      }
    } catch {
      // Continue to create a new deck if lookup fails
    }

    // Generate deck name based on mode and context
    let deckName = "New Deck";
    const currentPaper = papers[currentIndex];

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
        if ((newMode === 'related' || newMode === 'references' || newMode === 'relevant') && papers[currentIndex]) {
          params.set('seed', papers[currentIndex].id);
        }

        router.push(`/deck?${params.toString()}`);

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

      {/* Main Flex Column Layout - A, B, C stacked vertically */}
      <div className="flex flex-col h-full overflow-hidden">
        {/* Component A: Feed Mode Toggle and Categories */}
        <div className="flex-shrink-0 bg-background border-b border-border">
          <div className="w-full max-w-2xl mx-auto py-3 px-2 sm:px-4 flex flex-row lg:flex-col justify-between lg:justify-normal items-center gap-3">
            <div className="flex items-center gap-4">
              <FeedModeToggle
                onModeChange={handleFeedModeChange}
                onCreateNewDeck={handleCreateNewDeck}
                currentPaperId={papers[currentIndex]?.id}
              />
              <span className="text-xs font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                {currentIndex + 1} / {totalCount && totalCount > papers.length ? totalCount.toLocaleString() : papers.length}
              </span>

              {/* Auto-load PDF Toggle */}
              <TooltipProvider delayDuration={300}>
                <div className="flex items-center gap-1">
                  <label
                    className="flex items-center gap-2 cursor-pointer select-none"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileText className="h-3.5 w-3.5 text-muted-foreground" />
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
                        className="p-1 text-muted-foreground hover:text-foreground transition-colors"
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

        {/* Component B: Card Stack - Flexible height, scrollable */}
        <div className="flex-1 overflow-hidden flex items-center justify-center px-2 sm:px-4 relative">
          {isLoadingPapers && (
            <div className="absolute inset-0 z-50 flex items-center justify-center px-2 sm:px-4 py-4">
              <div className="relative w-full h-full max-w-3xl">
                {/* Stack of shimmer skeletons mimicking card stack */}
                {[2, 1, 0].map((offset) => (
                  <div
                    key={offset}
                    className={offset === 0 ? "relative h-full" : "absolute top-0 left-0 right-0 h-full"}
                    style={{
                      zIndex: 30 - offset * 10,
                      transform: offset > 0 ? `scale(${1 - offset * 0.03}) translateY(${offset * 12}px)` : undefined,
                    }}
                  >
                    <SwipeCardSkeleton />
                  </div>
                ))}
              </div>
            </div>
          )}

          {showPaywall && <PaywallCard />}

          {!showPaywall && currentIndex < papers.length ? (
            <div
              key={`deck-${feedMode}`}
              className={`relative w-full h-full py-4 transition-all duration-300 ${autoLoadPdf ? 'max-w-5xl' : 'max-w-sm md:max-w-xl lg:max-w-3xl'}`}
            >
              {/* Render stack of 3 cards (current + 2 behind) */}
              {[2, 1, 0].map((offset) => {
                const index = currentIndex + offset;
                if (index >= papers.length) return null;

                const isTopCard = offset === 0;
                const isNextCard = offset === 1; // The card directly behind the current one
                const zIndex = 30 - offset * 10;
                const scale = 1 - offset * 0.03;
                const translateY = offset * 12;

                return (
                  <div
                    key={papers[index].id}
                    className={
                      isTopCard
                        ? "relative h-full"
                        : "absolute top-0 left-0 right-0 h-full"
                    }
                    style={{
                      zIndex,
                      transform: !isTopCard
                        ? `scale(${scale}) translateY(${translateY}px)`
                        : undefined,
                      pointerEvents: isTopCard ? "auto" : "none",
                      transition: "transform 0.3s ease-out",
                      overflow: !isTopCard ? "hidden" : "visible",
                    }}
                  >
                    <SimpleSwipeCard
                      ref={isTopCard ? cardRef : null}
                      key={papers[index].id}
                      onSwipeLeft={isTopCard ? () => {
                        handleSwipe(papers[index].id, "skip", papers[index]);
                        setCurrentIndex((prev) => {
                          const newIndex = prev + 1;
                          console.log(
                            `[Deck] Swiped LEFT (skip) → index ${prev}→${newIndex}/${papers.length}, paper: "${papers[index]?.title?.substring(0, 60)}"`,
                          );
                          if (papers.length - newIndex <= 5 && onLowPapers) {
                            onLowPapers();
                          }
                          return newIndex;
                        });
                      } : undefined}
                      onSwipeRight={isTopCard ? () => {
                        handleSwipe(papers[index].id, "hot", papers[index]);
                        setCurrentIndex((prev) => {
                          const newIndex = prev + 1;
                          console.log(
                            `[Deck] Swiped RIGHT (hot) → index ${prev}→${newIndex}/${papers.length}, paper: "${papers[index]?.title?.substring(0, 60)}"`,
                          );
                          if (papers.length - newIndex <= 5 && onLowPapers) {
                            onLowPapers();
                          }
                          return newIndex;
                        });
                      } : undefined}
                      scrollLocked={scrollLocked}
                    >
                      <SwipeCard
                        paper={papers[index]}
                        onDetail={isTopCard ? () => handleDetailOpen(papers[index]) : () => {}}
                        loadPdf={(isTopCard || isNextCard) && autoLoadPdf} // Load PDF for current and next card if enabled
                        onScrollLockChange={isTopCard ? setScrollLocked : undefined}
                      />
                    </SimpleSwipeCard>
                  </div>
                );
              })}
            </div>
          ) : !showPaywall ? (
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
          ) : null}
        </div>

        {/* Component C: Bottom Bar - Fixed height at bottom */}
        <div className="flex-shrink-0 pb-4 px-4">
          <div className="w-full max-w-2xl mx-auto">
            <div className="bg-background/95 backdrop-blur-sm border border-border rounded-2xl shadow-2xl p-4">
              <div className="flex items-stretch justify-center gap-3">
                {/* Skip Button */}
                <Button
                  variant="outline"
                  className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 dark:hover:bg-red-950/30 transition-all rounded-xl"
                  onClick={handleSkip}
                  disabled={!canInteract}
                >
                  <X className="h-8 w-8 transition-transform group-hover:rotate-90 group-hover:scale-110 group-active:scale-90 group-active:rotate-180" />
                  <div className="md:flex hidden flex-col items-center gap-0.5">
                    <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                      SKIP
                    </span>
                  </div>
                </Button>

                {/* Save Button */}
                <Button
                  variant="outline"
                  className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 dark:hover:bg-blue-950/30 transition-all rounded-xl"
                  onClick={handleBookmark}
                  disabled={!canInteract}
                >
                  <Bookmark className="h-8 w-8" />
                  <div className="md:flex hidden flex-col items-center gap-0.5">
                    <span className="font-bold  text-xs sm:text-sm uppercase tracking-wide">
                      SAVE
                    </span>
                  </div>
                </Button>

                {/* Interested Button */}
                <Button
                  variant="default"
                  className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 dark:from-pink-600 dark:to-rose-600 dark:hover:from-pink-700 dark:hover:to-rose-700 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
                  onClick={handleHot}
                  disabled={!canInteract}
                >
                  <Image
                    src="/hot-paper-icon.ico"
                    alt="Interested"
                    width={32}
                    height={32}
                    className="brightness-0 invert transition-transform group-hover:scale-125 group-hover:rotate-12 group-active:scale-75 group-active:rotate-0"
                  />
                  <div className="flex-col items-center gap-0.5 hidden md:flex ">
                    <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">
                      INTERESTED
                    </span>
                  </div>
                </Button>
              </div>
            </div>
          </div>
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
                {papers[currentIndex]?.title
                  ? `"${papers[currentIndex].title.length > 80
                      ? papers[currentIndex].title.substring(0, 80) + '...'
                      : papers[currentIndex].title}"`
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
