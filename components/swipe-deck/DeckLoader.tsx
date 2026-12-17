"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { DBPaper } from "@/lib/papers";
import { Sparkles } from "lucide-react";
import { useDeckCache } from "@/lib/deckCache";
import { createClient } from "@/lib/supabase/client";
import PaperLoadingAnimation from "./PaperLoadingAnimation";

// Deck pulls in the card renderer with pdf.js, the markdown/KaTeX pipeline and
// confetti (~250 kB compressed). Loading it lazily keeps that out of the deck
// page's initial JavaScript: it downloads while the papers are being fetched,
// and not at all on the "New Deck" tab.
const Deck = dynamic(() => import("./Deck"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <PaperLoadingAnimation />
    </div>
  ),
});

// Track which decks have been loaded in this page session.
// Resets on page refresh (module re-evaluated), persists across tab switches.
const loadedThisSession = new Set<string>();

interface DeckLoaderProps {
  queries: string[];
  sortBy?: "relevance" | "date" | "citations";
}

// Helper to read include-seen preference per deck
const getIncludeSeen = (tabId: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const data = JSON.parse(localStorage.getItem('deck-include-seen') || '{}');
    return !!data[tabId];
  } catch {
    return false;
  }
};

export default function DeckLoader({
  queries,
  sortBy = "relevance",
}: DeckLoaderProps) {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") || "new";
  const tab = searchParams.get("tab");

  // Create a stable identifier from queries to prevent cache collision
  const queriesKey = queries.sort().join("|"); // Sort for consistency
  const queriesHash = queriesKey.substring(0, 50); // Use first 50 chars as fingerprint

  // Cache key should be unique per tab or queries (NOT including mode)
  // This allows papers to persist when switching modes within the same deck
  const deckId = tab
    ? tab // Saved decks: use tab parameter only
    : `q-${queriesHash}`; // Chatbot decks: use queries fingerprint only

  const { getCache, saveCache, clearCache, clearOldCaches, _hasHydrated } = useDeckCache();

  // Check if this deck should include already-seen papers
  const includeSeen = useMemo(() => {
    return tab ? getIncludeSeen(tab) : false;
  }, [tab]);

  // Clean up old caches on mount
  useEffect(() => {
    clearOldCaches();
  }, [clearOldCaches]);

  const [papers, setPapers] = useState<DBPaper[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [usedQueries, setUsedQueries] = useState<Set<string>>(new Set());
  const [seenPaperIds, setSeenPaperIds] = useState<Set<string>>(new Set());
  const [loadedDeckId, setLoadedDeckId] = useState<string | null>(null);
  const [traversePage, setTraversePage] = useState<number>(1);
  const [hasMoreTraverse, setHasMoreTraverse] = useState<boolean>(true);

  // Snapshot state for saved decks
  const [snapshotPage, setSnapshotPage] = useState<number>(1);
  const [snapshotExhausted, setSnapshotExhausted] = useState<boolean>(false);

  // Total available results from OpenAlex (for display)
  const [totalCount, setTotalCount] = useState<number>(0);

  // Trigger to force the main load effect to re-run (e.g., on sortBy change)
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // Track index per deck using a ref to avoid unnecessary re-renders
  const deckIndicesRef = useRef<Map<string, number>>(new Map());

  // Ref for debouncing database saves
  const dbSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Ref for debouncing cache saves on index change
  const cacheSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Ref for debouncing snapshot saves
  const snapshotSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Refs to access current values in handleIndexChange without adding deps
  const papersRef = useRef<DBPaper[]>(papers);
  const usedQueriesRef = useRef<Set<string>>(usedQueries);
  const seenPaperIdsRef = useRef<Set<string>>(seenPaperIds);
  papersRef.current = papers;
  usedQueriesRef.current = usedQueries;
  seenPaperIdsRef.current = seenPaperIds;

  // Track sortBy to detect changes
  const prevSortByRef = useRef(sortBy);

  // Ref to prevent concurrent fetchNextBatch calls (React state is stale in closures)
  const isFetchingRef = useRef(false);

  // Abort controller to cancel stale fetches
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (dbSaveTimeoutRef.current) {
        clearTimeout(dbSaveTimeoutRef.current);
      }
      if (cacheSaveTimeoutRef.current) {
        clearTimeout(cacheSaveTimeoutRef.current);
      }
      if (snapshotSaveTimeoutRef.current) {
        clearTimeout(snapshotSaveTimeoutRef.current);
      }
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      isFetchingRef.current = false;
    };
  }, []);

  // Track which deckId the prevSortByRef belongs to
  const prevDeckIdRef = useRef(deckId);

  // Detect sortBy changes and reload deck with new sorting
  useEffect(() => {
    // When switching decks, just sync the ref — don't treat it as a sort change
    if (prevDeckIdRef.current !== deckId) {
      prevDeckIdRef.current = deckId;
      prevSortByRef.current = sortBy;
      return;
    }

    if (prevSortByRef.current !== sortBy && loadedDeckId === deckId) {
      console.log(
        `[DeckSmartLoader] SortBy changed from ${prevSortByRef.current} to ${sortBy}, reloading deck`,
      );
      prevSortByRef.current = sortBy;

      // Abort any in-flight fetch
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      isFetchingRef.current = false;

      // Clear cache and force reload
      clearCache(deckId);
      setPapers([]);
      setUsedQueries(new Set());
      setSeenPaperIds(new Set());
      setSnapshotPage(1);
      setSnapshotExhausted(false);
      deckIndicesRef.current.set(deckId, 0);
      setIsInitialLoading(true);
      setLoadedDeckId(null);
      setReloadTrigger((t) => t + 1); // Force main load effect to re-run

      // Clear snapshot in DB for saved decks
      if (tab) {
        fetch(`/api/decks/${tab}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshot_ids: [], snapshot_page: 1, snapshot_exhausted: false, current_index: 0 }),
        }).catch((err) => console.error("[DeckSmartLoader] Error clearing snapshot:", err));
      }
    }
  }, [sortBy, deckId, loadedDeckId, clearCache, tab]);

  // Fetch papers from traverse endpoint (for related/references mode with swiped-right papers)
  const fetchFromTraverse = useCallback(
    async (headers: HeadersInit) => {
      if (!tab || !hasMoreTraverse) return [];

      const traverseMode =
        mode === "related" || mode === "references" ? mode : "related";
      console.log(
        `[DeckSmartLoader] Fetching from traverse endpoint, mode: ${traverseMode}, page: ${traversePage}`,
      );

      try {
        const response = await fetch(
          `/api/decks/${tab}/traverse?mode=${traverseMode}&page=${traversePage}&limit=10`,
          {
            headers,
          },
        );

        if (!response.ok) {
          console.log(
            "[DeckSmartLoader] Traverse endpoint returned error, skipping",
          );
          return [];
        }

        const data = await response.json();
        const traversePapers = data.papers || [];

        if (data.nextPage) {
          setTraversePage(data.nextPage);
        } else {
          setHasMoreTraverse(false);
        }

        return traversePapers;
      } catch (error) {
        console.error("[DeckSmartLoader] Error fetching from traverse:", error);
        return [];
      }
    },
    [tab, mode, traversePage, hasMoreTraverse],
  );

  // Save snapshot IDs to DB (debounced)
  const saveSnapshotToDb = useCallback((paperIds: string[], page: number, exhausted: boolean) => {
    if (!tab) return;

    if (snapshotSaveTimeoutRef.current) {
      clearTimeout(snapshotSaveTimeoutRef.current);
    }

    snapshotSaveTimeoutRef.current = setTimeout(() => {
      console.log(`[DeckSmartLoader] Saving snapshot: ${paperIds.length} IDs, page ${page}, exhausted: ${exhausted}`);
      fetch(`/api/decks/${tab}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          snapshot_ids: paperIds,
          snapshot_page: page,
          snapshot_exhausted: exhausted,
        }),
      }).catch((err) => console.error("[DeckSmartLoader] Error saving snapshot:", err));
    }, 1000);
  }, [tab]);

  // Fetch papers for a random query
  // force=true bypasses the snapshotExhausted guard (used for initial deck loads after state reset)
  const fetchNextBatch = useCallback(async (force = false) => {
    // Use ref for concurrency guard — React state is stale in closures
    if (isFetchingRef.current || (!force && snapshotExhausted)) return;
    isFetchingRef.current = true;

    setIsFetchingMore(true);

    // Create abort controller for this fetch
    const abortController = new AbortController();
    fetchAbortRef.current = abortController;

    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (session) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      let newPapers: DBPaper[] = [];

      // For related/references modes, try traverse endpoint first (uses swiped-right papers)
      if (
        (mode === "related" || mode === "references") &&
        tab &&
        hasMoreTraverse
      ) {
        const traversePapers = await fetchFromTraverse(headers);
        newPapers = traversePapers;
        console.log(
          `[DeckSmartLoader] Got ${newPapers.length} papers from traverse`,
        );
      }

      // Check if aborted
      if (abortController.signal.aborted) return;

      // If traverse didn't return papers or not in traverse mode, use standard query
      if (newPapers.length === 0) {
        // Get queries we haven't used yet
        const availableQueries = queries.filter((q) => !usedQueries.has(q));

        // If we've used all queries, reset and start over
        const queriesToUse =
          availableQueries.length > 0 ? availableQueries : queries;

        // Pick a random query
        const randomQuery =
          queriesToUse[Math.floor(Math.random() * queriesToUse.length)];

        console.log(
          `[DeckSmartLoader] Fetching papers for query: "${randomQuery}" (page offset: ${snapshotPage})`,
        );

        // Get sources from localStorage if available
        let sources: string[] = [];
        if (typeof window !== "undefined") {
          try {
            const savedSettings = localStorage.getItem("deckSettings");
            if (savedSettings) {
              const parsed = JSON.parse(savedSettings);
              if (parsed.sources && Array.isArray(parsed.sources)) {
                sources = parsed.sources;
              }
            }
          } catch (e) {
            console.error("[DeckSmartLoader] Error reading settings:", e);
          }
        }

        // Retry loop: if all papers on a page get filtered out (seen/no abstract),
        // advance to the next page instead of giving up. Max 5 retries to avoid infinite loops.
        // When force=true, snapshotPage may be stale (React state hasn't updated yet), so start from 1.
        let currentPage = force ? 1 : snapshotPage;
        const MAX_PAGE_RETRIES = 5;

        for (let attempt = 0; attempt < MAX_PAGE_RETRIES; attempt++) {
          const startOffset = (currentPage - 1) * 10;

          const response = await fetch("/api/search", {
            method: "POST",
            headers,
            body: JSON.stringify({
              query: randomQuery,
              maxResults: 10,
              sortBy,
              sources,
              start: startOffset,
            }),
          });

          // Check if aborted
          if (abortController.signal.aborted) return;

          if (!response.ok) {
            console.error(`Failed to fetch papers for query "${randomQuery}"`);
            return;
          }

          const data = await response.json();
          newPapers = data.papers || [];

          // Update total available count from OpenAlex
          if (data.totalCount) {
            setTotalCount(data.totalCount);
          }

          const rawCount = data.rawCount || 0;

          console.log(
            `[DeckSmartLoader] Search returned ${newPapers.length} papers (raw: ${rawCount}) for query "${randomQuery}" (sortBy: ${sortBy}, start: ${startOffset}, total: ${data.totalCount || '?'})`,
          );

          if (newPapers.length > 0) {
            // Got usable papers — advance page and break out of retry loop
            currentPage++;
            break;
          }

          if (rawCount === 0) {
            // OpenAlex itself had no results — truly exhausted
            console.log(`[DeckSmartLoader] OpenAlex returned 0 raw results, marking as exhausted`);
            setSnapshotExhausted(true);
            setSnapshotPage(currentPage);
            if (tab) {
              saveSnapshotToDb(
                papersRef.current.map(p => p.id),
                currentPage,
                true,
              );
            }
            isFetchingRef.current = false;
            setIsFetchingMore(false);
            return;
          }

          // OpenAlex had results but all were filtered — try next page
          console.log(`[DeckSmartLoader] All ${rawCount} papers filtered out, trying next page`);
          currentPage++;
        }

        setSnapshotPage(currentPage);

        // Mark this query as used
        setUsedQueries((prev) => new Set(prev).add(randomQuery));
      }

      // Check if aborted before updating state
      if (abortController.signal.aborted) return;

      // Deduplicate: only add papers we haven't seen in seenPaperIds
      const uniqueNewPapers = newPapers.filter(
        (p: DBPaper) => !seenPaperIds.has(p.id),
      );

      if (uniqueNewPapers.length > 0) {
        // Double-check dedup against existing papers array to prevent any duplicates
        setPapers((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const trulyNew = uniqueNewPapers.filter(
            (p) => !existingIds.has(p.id),
          );
          const updated = trulyNew.length > 0 ? [...prev, ...trulyNew] : prev;

          // Save snapshot IDs to DB for saved decks
          if (tab && trulyNew.length > 0) {
            saveSnapshotToDb(
              updated.map(p => p.id),
              snapshotPage + 1,
              false,
            );
          }

          return updated;
        });
        setSeenPaperIds((prev) => {
          const newSet = new Set(prev);
          uniqueNewPapers.forEach((p: DBPaper) => newSet.add(p.id));
          return newSet;
        });

        // Track impressions for authenticated users to prevent showing same papers again
        if (session) {
          console.log(
            `[DeckSmartLoader] Tracking ${uniqueNewPapers.length} impressions for authenticated user`,
          );

          // Batch all impressions in a single request
          fetch("/api/impressions", {
            method: "POST",
            headers,
            body: JSON.stringify({
              papers: uniqueNewPapers.map((paper: DBPaper) => ({
                paperId: paper.id,
                paper,
              })),
            }),
          })
            .then(() => {
              console.log(
                `[DeckSmartLoader] Successfully tracked ${uniqueNewPapers.length} impressions`,
              );
            })
            .catch((err) =>
              console.error("Failed to track impressions:", err),
            );
        }
      }

      console.log(
        `[DeckSmartLoader] Added ${uniqueNewPapers.length} new papers, total: ${papers.length + uniqueNewPapers.length}`,
      );
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error(`Error fetching papers:`, error);
    } finally {
      isFetchingRef.current = false;
      setIsFetchingMore(false);
      setIsInitialLoading(false);
    }
  }, [
    queries,
    usedQueries,
    seenPaperIds,
    papers.length,
    isFetchingMore,
    sortBy,
    mode,
    tab,
    hasMoreTraverse,
    fetchFromTraverse,
    snapshotPage,
    snapshotExhausted,
    saveSnapshotToDb,
  ]);

  // Get current index for this deck
  const getCurrentIndex = useCallback(() => {
    return deckIndicesRef.current.get(deckId) || 0;
  }, [deckId]);

  // Update index for current deck
  const updateCurrentIndex = useCallback(
    (newIndex: number) => {
      deckIndicesRef.current.set(deckId, newIndex);
    },
    [deckId],
  );

  // Save cache whenever state changes (but only for the current deck)
  useEffect(() => {
    if (papers.length > 0 && loadedDeckId === deckId) {
      const currentIndex = getCurrentIndex();
      console.log(
        `[DeckSmartLoader] Saving cache for deck ${deckId} with ${papers.length} papers at index ${currentIndex}`,
      );
      saveCache(deckId, {
        papers,
        currentIndex,
        usedQueries,
        seenPaperIds,
      });
    }
  }, [
    papers,
    usedQueries,
    seenPaperIds,
    deckId,
    loadedDeckId,
    saveCache,
    getCurrentIndex,
  ]);

  // Load deck when deckId changes or hydration completes
  useEffect(() => {
    // Wait for hydration to complete before checking cache
    if (!_hasHydrated) {
      console.log(`[DeckSmartLoader] Waiting for cache hydration...`);
      return;
    }

    // Only reload if the deck has actually changed
    if (loadedDeckId === deckId) {
      console.log(`[DeckSmartLoader] Deck ${deckId} already loaded, skipping`);
      return;
    }

    console.log(`[DeckSmartLoader] Switching to deck ${deckId}`);

    // Abort any in-flight fetch from previous deck
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
    }

    // Only use localStorage cache for tab switches within the same session.
    // On page refresh (loadedThisSession is empty), always fetch fresh papers.
    const isTabSwitch = loadedThisSession.has(deckId);
    const cached = isTabSwitch ? getCache(deckId) : null;

    // Mark this deck as loaded in the current session (for future tab switches)
    loadedThisSession.add(deckId);

    if (cached && cached.papers.length > 0) {
      // Show cached papers immediately (no loading screen)
      console.log(
        `[DeckSmartLoader] Instant restore: ${cached.papers.length} papers from cache for deck ${deckId} at index ${cached.currentIndex}`,
        `\n  Current paper: "${cached.papers[cached.currentIndex]?.title?.substring(0, 60)}"`,
      );
      setPapers(cached.papers);
      setUsedQueries(cached.usedQueries);
      setSeenPaperIds(cached.seenPaperIds);
      deckIndicesRef.current.set(deckId, cached.currentIndex);
      setIsInitialLoading(false);
      setLoadedDeckId(deckId);

      // Async: filter swiped papers and sync DB index in background
      (async () => {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        // Sync index and snapshot state from database for saved decks
        if (tab && user) {
          try {
            const { data: deckData } = await supabase
              .from("decks")
              .select("current_index, snapshot_page, snapshot_exhausted")
              .eq("id", tab)
              .eq("user_id", user.id)
              .single();

            if (deckData?.current_index !== undefined && deckData.current_index !== cached.currentIndex) {
              const dbIdx = Math.max(0, Math.min(deckData.current_index, cached.papers.length - 1));
              console.log(
                `[DeckSmartLoader] Syncing index from DB: ${dbIdx}`,
              );
              deckIndicesRef.current.set(deckId, dbIdx);
            }
            if (deckData?.snapshot_page) setSnapshotPage(deckData.snapshot_page);
            if (deckData?.snapshot_exhausted) setSnapshotExhausted(deckData.snapshot_exhausted);
          } catch (error) {
            console.error(
              "[DeckSmartLoader] Error fetching deck from database:",
              error,
            );
          }
        }

        // Filter out swiped papers in background
        if (user && !includeSeen) {
          const { data: interactions } = await supabase
            .from("work_interactions")
            .select("work_id")
            .eq("user_id", user.id);

          const swipedWorkIds = new Set(
            interactions?.map((i) => i.work_id) || [],
          );

          console.log(
            `[DeckSmartLoader] Swiped papers so far: ${swipedWorkIds.size} total`,
            swipedWorkIds.size <= 20 ? Array.from(swipedWorkIds) : `(showing first 20: ${Array.from(swipedWorkIds).slice(0, 20).join(', ')})`,
          );

          const filteredPapers = cached.papers.filter(
            (p) => !swipedWorkIds.has(p.id),
          );

          const removedCount = cached.papers.length - filteredPapers.length;
          if (removedCount > 0) {
            console.log(
              `[DeckSmartLoader] Background filter: removed ${removedCount} swiped papers from ${cached.papers.length}`,
            );
            if (filteredPapers.length > 0) {
              setPapers(filteredPapers);
              // Clamp index if needed
              const currentIdx = deckIndicesRef.current.get(deckId) || 0;
              if (currentIdx >= filteredPapers.length) {
                deckIndicesRef.current.set(deckId, Math.max(0, filteredPapers.length - 1));
              }
              // If running low after filtering, proactively fetch more
              const remaining = filteredPapers.length - (deckIndicesRef.current.get(deckId) || 0);
              if (remaining < 5) {
                console.log(
                  `[DeckSmartLoader] Only ${remaining} papers remaining after filter, fetching more`,
                );
                fetchNextBatch();
              }
            } else {
              // All cached papers were swiped — fetch fresh
              console.log(
                `[DeckSmartLoader] All cached papers were swiped, fetching fresh data`,
              );
              setPapers([]);
              setUsedQueries(new Set());
              setSeenPaperIds(new Set());
              deckIndicesRef.current.set(deckId, 0);
              setIsInitialLoading(true);
              fetchNextBatch(true);
            }
          }
        }

      })();
    } else {
      // No localStorage cache — try to restore from DB snapshot (for saved decks)
      const loadDeck = async () => {
        setPapers([]);
        setUsedQueries(new Set());
        setSeenPaperIds(new Set());
        deckIndicesRef.current.set(deckId, 0);
        setIsInitialLoading(true);
        setLoadedDeckId(deckId);

        if (tab) {
          const supabase = createClient();
          const {
            data: { user },
          } = await supabase.auth.getUser();

          if (user) {
            try {
              const { data: deckData } = await supabase
                .from("decks")
                .select("current_index, snapshot_ids, snapshot_page, snapshot_exhausted")
                .eq("id", tab)
                .eq("user_id", user.id)
                .single();

              // Restore from DB snapshot if available
              if (deckData?.snapshot_ids && deckData.snapshot_ids.length > 0) {
                console.log(
                  `[DeckSmartLoader] Restoring snapshot: ${deckData.snapshot_ids.length} papers, page ${deckData.snapshot_page}, index ${deckData.current_index}`,
                );

                // Restore snapshot state
                setSnapshotPage(deckData.snapshot_page || 1);
                setSnapshotExhausted(deckData.snapshot_exhausted || false);

                // Fetch full paper data from works table / OpenAlex
                const response = await fetch("/api/works/batch", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ids: deckData.snapshot_ids, full: true }),
                });

                if (response.ok) {
                  const data = await response.json();
                  const snapshotPapers = data.papers || [];

                  if (snapshotPapers.length > 0) {
                    console.log(
                      `[DeckSmartLoader] Restored ${snapshotPapers.length} papers from snapshot`,
                    );
                    setPapers(snapshotPapers);
                    setSeenPaperIds(new Set(snapshotPapers.map((p: DBPaper) => p.id)));

                    // Restore index
                    const idx = Math.min(deckData.current_index || 0, snapshotPapers.length - 1);
                    deckIndicesRef.current.set(deckId, Math.max(0, idx));

                    setIsInitialLoading(false);
                    return; // Done — snapshot restored successfully
                  }
                }

                console.log("[DeckSmartLoader] Snapshot restore failed, fetching fresh");
              }

              // No snapshot or restore failed — reset DB state
              if (deckData?.current_index && deckData.current_index > 0) {
                fetch(`/api/decks/${tab}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ current_index: 0, snapshot_ids: [], snapshot_page: 1, snapshot_exhausted: false }),
                }).catch((err) =>
                  console.error("[DeckSmartLoader] Error resetting db state:", err),
                );
              }
            } catch (error) {
              console.error(
                "[DeckSmartLoader] Error fetching deck from database:",
                error,
              );
            }
          }
        }

        // No snapshot available — fetch fresh from search API
        console.log(
          `[DeckSmartLoader] Fetching fresh data for deck ${deckId} with queries:`,
          queries,
        );
        setSnapshotPage(1);
        setSnapshotExhausted(false);
        fetchNextBatch(true);
      };

      loadDeck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, _hasHydrated, reloadTrigger]); // Re-run when deckId changes, hydration completes, or sortBy triggers reload

  // Get initial index for Deck - memoized to prevent unnecessary re-renders
  const initialIndex = getCurrentIndex();

  // Callbacks for Deck - stable references
  const handleIndexChange = useCallback(
    (newIndex: number) => {
      // Skip if index hasn't actually changed (e.g., mount notification or callback recreation)
      const currentRefIndex = deckIndicesRef.current.get(deckId) ?? 0;
      if (newIndex === currentRefIndex) {
        return;
      }

      updateCurrentIndex(newIndex);

      console.log(
        `[DeckSmartLoader] Index changed to ${newIndex} for deck ${deckId} (${papersRef.current.length} papers total)`,
      );

      // Debounced cache save so the index persists across reloads
      if (cacheSaveTimeoutRef.current) {
        clearTimeout(cacheSaveTimeoutRef.current);
      }
      cacheSaveTimeoutRef.current = setTimeout(() => {
        const currentPapers = papersRef.current;
        if (currentPapers.length > 0) {
          saveCache(deckId, {
            papers: currentPapers,
            currentIndex: newIndex,
            usedQueries: usedQueriesRef.current,
            seenPaperIds: seenPaperIdsRef.current,
          });
        }
      }, 500);

      // Debounced save to database for saved decks (not chatbot decks)
      // Only save if this is a saved deck (has tab parameter which is the deck UUID)
      if (tab) {
        // Clear any pending save
        if (dbSaveTimeoutRef.current) {
          clearTimeout(dbSaveTimeoutRef.current);
        }

        // Debounce: save to database after 1 second of no changes
        dbSaveTimeoutRef.current = setTimeout(async () => {
          try {
            console.log(
              `[DeckSmartLoader] Saving index ${newIndex} to database for deck ${tab}`,
            );
            await fetch(`/api/decks/${tab}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ current_index: newIndex }),
            });
          } catch (error) {
            console.error(
              "[DeckSmartLoader] Error saving index to database:",
              error,
            );
          }
        }, 1000);
      }
    },
    [updateCurrentIndex, tab, deckId, saveCache],
  );

  const handleLowPapers = useCallback(() => {
    // Fetch more when we have fewer than 5 papers left
    const currentIdx = getCurrentIndex();
    if (papers.length - currentIdx < 5 && !isFetchingMore && !snapshotExhausted) {
      console.log("[DeckSmartLoader] Running low on papers, fetching more...");
      fetchNextBatch();
    }
  }, [papers.length, isFetchingMore, fetchNextBatch, getCurrentIndex, snapshotExhausted]);

  // Reset deck: clear snapshot and re-fetch from scratch
  const handleResetDeck = useCallback(() => {
    console.log(`[DeckSmartLoader] Resetting deck ${deckId}`);

    // Clear local state
    setPapers([]);
    setUsedQueries(new Set());
    setSeenPaperIds(new Set());
    setSnapshotPage(1);
    setSnapshotExhausted(false);
    deckIndicesRef.current.set(deckId, 0);
    clearCache(deckId);
    setIsInitialLoading(true);

    // Clear snapshot in DB
    if (tab) {
      fetch(`/api/decks/${tab}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          snapshot_ids: [],
          snapshot_page: 1,
          snapshot_exhausted: false,
          current_index: 0,
        }),
      }).catch((err) => console.error("[DeckSmartLoader] Error resetting snapshot:", err));
    }

    // Fetch fresh papers (force=true to bypass stale snapshotExhausted in closure)
    fetchNextBatch(true);
  }, [deckId, tab, clearCache, fetchNextBatch]);

  // Delete deck handler
  const handleDeleteDeck = useCallback(async () => {
    if (!tab) return;

    try {
      const response = await fetch(`/api/decks/${tab}`, {
        method: "DELETE",
      });

      if (response.ok) {
        console.log(`[DeckSmartLoader] Deck ${tab} deleted`);
        clearCache(deckId);
        // Navigate to deck page without tab param
        window.location.href = "/console/deck";
      }
    } catch (error) {
      console.error("[DeckSmartLoader] Error deleting deck:", error);
    }
  }, [tab, deckId, clearCache]);

  if (isInitialLoading) {
    return (
      <div className="flex-1 overflow-hidden flex items-center justify-center bg-white dark:bg-gray-900">
        <div className="text-center space-y-4 px-4 -mt-48">
          {/* Animated SVG */}
          <div className="w-48 h-48 mx-auto">
            <PaperLoadingAnimation />
          </div>

          {/* Loading Message */}
          <h2 className="text-2xl font-bold text-black dark:text-white">
            Loading Your Deck of Papers
            <span className="inline-flex w-6">
              <span className="animate-[blink_1.4s_ease-in-out_infinite]">
                .
              </span>
              <span className="animate-[blink_1.4s_ease-in-out_0.2s_infinite]">
                .
              </span>
              <span className="animate-[blink_1.4s_ease-in-out_0.4s_infinite]">
                .
              </span>
            </span>
          </h2>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden animate-slideUpFadeIn relative">
      <Deck
        key={deckId}
        initialPapers={papers}
        initialIndex={initialIndex}
        onIndexChange={handleIndexChange}
        onLowPapers={handleLowPapers}
        isExhausted={snapshotExhausted}
        totalCount={totalCount}
        onResetDeck={handleResetDeck}
        onDeleteDeck={tab ? handleDeleteDeck : undefined}
      />

      {/* Fetching indicator */}
      {isFetchingMore && (
        <div className="absolute top-4 right-4 z-50 bg-white dark:bg-gray-800 rounded-full px-4 py-2 shadow-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Sparkles
              className="w-4 h-4 text-purple-500 animate-spin"
              style={{ animationDuration: "2s" }}
            />
            <span className="text-sm text-gray-600 dark:text-gray-300">
              Finding more papers...
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
