"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import confetti from "canvas-confetti";
import SimpleSwipeCard, { SimpleSwipeCardRef } from "./SimpleSwipeCard";
import SwipeCard from "./SwipeCard";
import BottomBar from "./BottomBar";
import SwipeMeter from "./SwipeMeter";
import AuthGateModal from "./AuthGateModal";
import DetailSheet from "./DetailSheet";
import PaywallCard from "./PaywallCard";
import BookmarkDialog from "./BookmarkDialog";
import DeckSettings, { DeckSettingsType } from "./DeckSettings";
import FeedModeToggle from "./FeedModeToggle";
import RecommendedFeedModal from "./RecommendedFeedModal";
import ProjectRequiredModal from "./ProjectRequiredModal";
import { ArxivPaper, ARXIV_CATEGORIES } from "@/lib/arxiv";
import { useAuthStore, useQuotaStore } from "@/lib/store";
import { useToast } from "@/components/ui/toast";
import { PDFCacheProvider } from "@/lib/pdfCache";
import { useFeedMode, FeedMode } from "@/hooks/useFeedMode";
import { Button } from "./ui/button";
import { Filter, X, Heart, Bookmark } from "lucide-react";

interface DeckProps {
  initialPapers: ArxivPaper[];
}

export default function Deck({ initialPapers }: DeckProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<ArxivPaper | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [paperToBookmark, setPaperToBookmark] = useState<ArxivPaper | null>(
    null
  );
  const [isLoadingPapers, setIsLoadingPapers] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [currentCategories, setCurrentCategories] = useState<string[]>([]);
  const [hasMorePapers, setHasMorePapers] = useState(true);
  const [scrollLocked, setScrollLocked] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [showRecommendedModal, setShowRecommendedModal] = useState(false);
  const [showProjectRequiredModal, setShowProjectRequiredModal] =
    useState(false);
  const [recommendedMode, setRecommendedMode] = useState<{
    active: boolean;
    projectId: string | null;
  }>({ active: false, projectId: null });
  const cardRef = useRef<SimpleSwipeCardRef>(null);

  const { isAuthenticated } = useAuthStore();
  const { rightsUsed, rightsLimit, setQuota } = useQuotaStore();
  const { showToast } = useToast();
  const { mode: feedMode } = useFeedMode();
  const hasFetchedQuotaRef = useRef(false);
  const feedModeChangeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previousStreakRef = useRef<number>(0);

  // Confetti effect for streak milestones
  const triggerStreakConfetti = useCallback(() => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.9 }, // From bottom of screen
      colors: ['#FF6B35', '#FF8C42', '#FFA64D', '#FFB84D'], // Flame colors (orange/red gradient)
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

    // Load categories from localStorage
    const saved = localStorage.getItem("deckSettings");
    if (saved) {
      try {
        const settings = JSON.parse(saved) as DeckSettingsType;
        setCurrentCategories(settings.categories);
      } catch (e) {
        console.error("Error loading deck settings:", e);
      }
    }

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

  // Infinite loading: fetch more papers when running low
  useEffect(() => {
    const remainingPapers = papers.length - currentIndex;

    console.log(
      `[Infinite Scroll Effect] Triggered - remaining: ${remainingPapers}, isLoadingMore: ${isLoadingMore}, isLoadingPapers: ${isLoadingPapers}, recommendedMode.active: ${recommendedMode.active}`
    );

    // If less than 3 papers remaining and not already loading, fetch more
    // Don't trigger while papers are being loaded initially
    // Also don't trigger if we just switched to recommended mode (let it settle first)
    if (
      remainingPapers < 3 &&
      !isLoadingMore &&
      !isLoadingPapers &&
      !showPaywall &&
      hasMorePapers
    ) {
      console.log(
        `[Infinite Scroll Effect] Condition met, calling fetchMorePapers()`
      );
      fetchMorePapers();
    } else {
      console.log(`[Infinite Scroll Effect] Condition NOT met, skipping fetch`);
    }
  }, [
    currentIndex,
    papers.length,
    isLoadingMore,
    isLoadingPapers,
    showPaywall,
    hasMorePapers,
    recommendedMode,
  ]);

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
        e.target instanceof HTMLTextArea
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
          window.open(currentPaper.pdf_url, "_blank");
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

  const fetchMorePapers = async () => {
    if (isLoadingMore || !hasMorePapers) return;

    setIsLoadingMore(true);

    try {
      const params = new URLSearchParams();
      if (currentCategories.length > 0) {
        params.set("cats", currentCategories.join(","));
      }

      // Add cursor for pagination
      if (nextCursor) {
        params.set("cursor", nextCursor);
      }

      let response;

      // Check if we're in recommended mode
      console.log(`[fetchMorePapers] recommendedMode:`, recommendedMode);
      console.log(`[fetchMorePapers] feedMode:`, feedMode);

      if (recommendedMode.active && recommendedMode.projectId) {
        // Fetch more recommended papers
        console.log(`[fetchMorePapers] Fetching MORE recommended papers`);
        params.set("projectId", recommendedMode.projectId);
        response = await fetch(`/api/papers/recommended?${params.toString()}`);
      } else {
        // Normal feed mode
        console.log(
          `[fetchMorePapers] Fetching MORE papers in ${feedMode} mode`
        );
        params.set("mode", feedMode);
        response = await fetch(`/api/papers?${params.toString()}`);
      }

      if (!response.ok) {
        throw new Error("Failed to fetch more papers");
      }

      const data = await response.json();
      const newPapers = data.items || [];

      // Update cursor for next fetch
      if (data.nextCursor) {
        setNextCursor(data.nextCursor);
      } else {
        setHasMorePapers(false);
      }

      if (newPapers.length > 0) {
        // Append new papers, filtering out any duplicates
        setPapers((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const uniqueNew = newPapers.filter(
            (p: ArxivPaper) => !existingIds.has(p.id)
          );

          // If no new unique papers were added, stop fetching more
          if (uniqueNew.length === 0) {
            console.log("[Deck] No new unique papers, stopping infinite load");
            setHasMorePapers(false);
          }

          return [...prev, ...uniqueNew];
        });
      } else {
        // No papers returned, stop trying to fetch more
        console.log(
          "[Deck] No papers returned from API, stopping infinite load"
        );
        setHasMorePapers(false);
      }
    } catch (error) {
      console.error("Error fetching more papers:", error);
      // On error, stop trying to fetch more to prevent infinite loop
      setHasMorePapers(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleSwipe = useCallback(
    async (
      paperId: string,
      action: "hot" | "skip" | "bookmark",
      paper?: ArxivPaper,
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
            const newStreak = data.streak.current_streak;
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

  const handleBookmarkConfirm = async (projectId: string) => {
    if (!paperToBookmark) return;

    try {
      // First save the bookmark interaction
      await handleSwipe(paperToBookmark.id, "bookmark", paperToBookmark);

      // Then add to the selected project - pass full paper object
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
    } catch (error) {
      console.error("Error bookmarking paper:", error);
      showToast({ message: "Failed to save to project", type: "error" });
    }
  };

  const handleDetailOpen = (paper: ArxivPaper) => {
    setSelectedPaper(paper);
    setShowDetail(true);
  };

  const handleSettingsApply = async (settings: DeckSettingsType) => {
    setIsLoadingPapers(true);

    try {
      // Save categories for future fetches
      setCurrentCategories(settings.categories);

      // Clear recommended mode when changing settings
      setRecommendedMode({ active: false, projectId: null });

      // Build query params
      const params = new URLSearchParams();
      params.set("cats", settings.categories.join(","));
      params.set("mode", feedMode);

      // Fetch new papers based on settings
      const response = await fetch(`/api/papers?${params.toString()}`);
      if (!response.ok) {
        throw new Error("Failed to fetch papers");
      }

      const data = await response.json();

      // Reset deck with new papers and re-enable infinite loading
      setPapers(data.items || []);
      setCurrentIndex(0);
      setHasMorePapers(true);
      setNextCursor(data.nextCursor || null);

      showToast({
        message: `Loaded ${data.items?.length || 0} papers`,
        type: "success",
      });
    } catch (error) {
      console.error("Error fetching papers:", error);
      showToast({
        message: "Failed to load papers",
        type: "error",
      });
    } finally {
      setIsLoadingPapers(false);
    }
  };

  const handleFeedModeChange = async (newMode: FeedMode) => {
    console.log(
      `[Deck] Switching feed mode to: ${newMode}, currently in recommended: ${recommendedMode.active}, feedMode: ${feedMode}`
    );

    // No guard needed - let the user switch modes as they want
    // The debounce timeout below will handle rapid repeated calls

    // Clear any pending timeout to debounce rapid mode changes
    if (feedModeChangeTimeoutRef.current) {
      clearTimeout(feedModeChangeTimeoutRef.current);
    }

    // Cancel any in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Clear recommended mode when switching feed modes
    console.log(
      `[Deck] Clearing recommended mode (was: ${recommendedMode.active})`
    );
    setRecommendedMode({ active: false, projectId: null });

    // Show loading state immediately
    setIsLoadingPapers(true);

    // Debounce: wait 300ms before actually fetching
    feedModeChangeTimeoutRef.current = setTimeout(async () => {
      try {
        // Create new abort controller for this request
        abortControllerRef.current = new AbortController();

        // Build query params with new mode
        const params = new URLSearchParams();
        if (currentCategories.length > 0) {
          params.set("cats", currentCategories.join(","));
        }
        params.set("mode", newMode);

        // Fetch new papers based on new mode
        const response = await fetch(`/api/papers?${params.toString()}`, {
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          throw new Error("Failed to fetch papers");
        }

        const data = await response.json();

        // Reset deck with new papers and re-enable infinite loading
        setPapers(data.items || []);
        setCurrentIndex(0);
        setHasMorePapers(true);
        setNextCursor(data.nextCursor || null);

        showToast({
          message: `Switched to ${newMode} mode`,
          type: "success",
        });
      } catch (error) {
        // Don't show error if request was aborted (user switched modes again)
        if (error instanceof Error && error.name === "AbortError") {
          console.log("[Deck] Feed mode change aborted (user switched again)");
          return;
        }

        console.error("Error fetching papers:", error);
        showToast({
          message: "Failed to load papers",
          type: "error",
        });
      } finally {
        setIsLoadingPapers(false);
      }
    }, 300); // 300ms debounce delay
  };

  const handleRecommendedClick = async () => {
    // If not authenticated, show auth modal
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }

    // Check if user has projects
    try {
      const response = await fetch("/api/projects");
      if (!response.ok) {
        throw new Error("Failed to fetch projects");
      }
      const data = await response.json();
      const projects = data.projects || [];

      if (projects.length === 0) {
        // No projects, show project required modal
        setShowProjectRequiredModal(true);
      } else {
        // Has projects, show project selector modal
        setShowRecommendedModal(true);
      }
    } catch (error) {
      console.error("Error checking projects:", error);
      showToast({
        message: "Failed to check projects",
        type: "error",
      });
    }
  };

  const handleProjectSelect = async (projectId: string) => {
    console.log("[Deck] Selected project for recommendations:", projectId);
    setIsLoadingPapers(true);

    try {
      // Fetch recommended papers for this project
      const params = new URLSearchParams();
      params.set("projectId", projectId);
      if (currentCategories.length > 0) {
        params.set("cats", currentCategories.join(","));
      }

      const response = await fetch(
        `/api/papers/recommended?${params.toString()}`
      );
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to fetch recommended papers");
      }

      const data = await response.json();

      console.log(
        `[Deck] Loaded ${data.items?.length || 0} recommended papers`
      );
      console.log(`[Deck] First paper:`, data.items?.[0]?.title);

      // Enable recommended mode FIRST, before setting papers
      // This ensures the infinite scroll effect sees the correct mode
      setRecommendedMode({ active: true, projectId });

      // Reset deck with recommended papers synchronously
      // All state updates happen together to prevent race condition
      setPapers(data.items || []);
      setCurrentIndex(0);
      setHasMorePapers(true);
      setNextCursor(data.nextCursor || null);
      setIsLoadingPapers(false);

      console.log(`[Deck] Recommended mode active, papers updated`);

      showToast({
        message: `Loaded recommendations from ${data.projectName}`,
        type: "success",
      });
    } catch (error) {
      console.error("Error fetching recommended papers:", error);
      showToast({
        message:
          error instanceof Error
            ? error.message
            : "Failed to load recommendations",
        type: "error",
      });
      setIsLoadingPapers(false);
    }
  };

  return (
    <PDFCacheProvider>
      <DeckSettings
        open={showSettings}
        onOpenChange={setShowSettings}
        onApply={handleSettingsApply}
      />

      {/* Main Flex Column Layout - A, B, C stacked vertically */}
      <div className="flex flex-col h-full overflow-hidden">
        {/* Component A: Feed Mode Toggle and Categories */}
        <div className="flex-shrink-0 bg-background border-b border-border">
          <div className="w-full max-w-2xl mx-auto py-3 px-2 sm:px-4 flex flex-row lg:flex-col justify-between lg:justify-normal items-center gap-3">
            <FeedModeToggle
              onModeChange={handleFeedModeChange}
              onRecommendedClick={handleRecommendedClick}
              isRecommendedActive={recommendedMode.active}
            />

            {/* Category Pills Display - only show for authenticated users */}
            {isAuthenticated && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {currentCategories.length === 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowSettings(true)}
                    className="gap-2 text-xs"
                  >
                    <Filter className="h-3 w-3" />
                    Select Categories
                  </Button>
                ) : (
                  <>
                    {currentCategories.slice(0, 5).map((cat) => {
                      const category = ARXIV_CATEGORIES.find(
                        (c) => c.id === cat
                      );
                      return (
                        <Button
                          key={cat}
                          variant="secondary"
                          size="sm"
                          className="gap-1 text-xs h-7 px-2 lg:block hidden"
                        >
                          {category?.name.split(" ")[0] || cat}
                        </Button>
                      );
                    })}
                    {currentCategories.length > 5 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="text-xs h-7 px-2 lg:block hidden"
                      >
                        +{currentCategories.length - 5} more
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowSettings(true)}
                      className="gap-1 text-xs h-7 px-2"
                    >
                      <Filter className="h-3 w-3" />
                      Edit
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Component B: Card Stack - Flexible height, scrollable */}
        <div className="flex-1 overflow-hidden flex items-center justify-center px-2 sm:px-4 relative">
          {isLoadingPapers && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-sm z-50">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                <p className="text-sm text-muted-foreground">
                  Loading papers...
                </p>
              </div>
            </div>
          )}

          {showPaywall && <PaywallCard />}

          {!showPaywall && currentIndex < papers.length ? (
            <div
              key={`deck-${
                recommendedMode.active
                  ? "recommended-" + recommendedMode.projectId
                  : "normal"
              }`}
              className="relative w-full max-w-7xl h-full py-4"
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
                    {isTopCard ? (
                      <SimpleSwipeCard
                        ref={cardRef}
                        key={papers[index].id}
                        onSwipeLeft={() => {
                          handleSwipe(papers[index].id, "skip", papers[index]);
                          setCurrentIndex((prev) => prev + 1);
                        }}
                        onSwipeRight={() => {
                          handleSwipe(papers[index].id, "hot", papers[index]);
                          setCurrentIndex((prev) => prev + 1);
                        }}
                        scrollLocked={scrollLocked}
                      >
                        <SwipeCard
                          paper={papers[index]}
                          onDetail={() => handleDetailOpen(papers[index])}
                          loadPdf={true}
                          onScrollLockChange={setScrollLocked}
                        />
                      </SimpleSwipeCard>
                    ) : (
                      <SwipeCard
                        paper={papers[index]}
                        onDetail={() => {}}
                        loadPdf={isNextCard} // Preload the next card's PDF
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : !showPaywall ? (
            <div className="text-center text-muted-foreground">
              <p className="text-lg">No more papers</p>
              <p className="text-sm mt-2">Come back tomorrow for fresh picks</p>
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
                  className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 dark:hover:bg-red-950/30 transition-all rounded-xl"
                  onClick={handleSkip}
                  disabled={!canInteract}
                >
                  <X className="h-8 w-8" />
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
                  className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
                  onClick={handleHot}
                  disabled={!canInteract}
                >
                  <Heart className="h-8 w-8 fill-current" />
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

      <RecommendedFeedModal
        open={showRecommendedModal}
        onClose={() => setShowRecommendedModal(false)}
        onProjectSelect={handleProjectSelect}
      />

      <ProjectRequiredModal
        open={showProjectRequiredModal}
        onClose={() => setShowProjectRequiredModal(false)}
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
    </PDFCacheProvider>
  );
}
