'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Deck from './Deck';
import { ArxivPaper } from '@/lib/papers';
import { Sparkles } from 'lucide-react';
import { useDeckCache } from '@/lib/deckCache';
import { createClient } from '@/lib/supabase/client';

interface DeckSmartLoaderProps {
  queries: string[];
  sortBy?: 'relevance' | 'date';
}

export default function DeckSmartLoader({ queries, sortBy = 'relevance' }: DeckSmartLoaderProps) {
  const searchParams = useSearchParams();
  const mode = searchParams.get('mode') || 'new';
  const tab = searchParams.get('tab');

  // Create a stable identifier from queries to prevent cache collision
  const queriesKey = queries.sort().join('|'); // Sort for consistency
  const queriesHash = queriesKey.substring(0, 50); // Use first 50 chars as fingerprint

  // Cache key should be unique per tab+queries+mode combination
  const deckId = tab
    ? `${tab}-${mode}` // Saved decks: use tab parameter
    : `q-${queriesHash}-${mode}`; // Chatbot decks: use queries fingerprint

  const { getCache, saveCache, clearOldCaches } = useDeckCache();

  // Clean up old caches on mount
  useEffect(() => {
    clearOldCaches();
  }, [clearOldCaches]);

  const [papers, setPapers] = useState<ArxivPaper[]>([]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [usedQueries, setUsedQueries] = useState<Set<string>>(new Set());
  const [seenPaperIds, setSeenPaperIds] = useState<Set<string>>(new Set());
  const [loadedDeckId, setLoadedDeckId] = useState<string | null>(null);

  // Track index per deck using a ref to avoid unnecessary re-renders
  const deckIndicesRef = useRef<Map<string, number>>(new Map());

  // Fetch papers for a random query
  const fetchNextBatch = useCallback(async () => {
    if (isFetchingMore) return;

    // Get queries we haven't used yet
    const availableQueries = queries.filter(q => !usedQueries.has(q));

    // If we've used all queries, reset and start over
    const queriesToUse = availableQueries.length > 0 ? availableQueries : queries;

    // Pick a random query
    const randomQuery = queriesToUse[Math.floor(Math.random() * queriesToUse.length)];

    console.log(`[DeckSmartLoader] Fetching 10 papers for random query: "${randomQuery}"`);

    setIsFetchingMore(true);

    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();

      // Get sources from localStorage if available
      let sources: string[] = [];
      if (typeof window !== 'undefined') {
        try {
          const savedSettings = localStorage.getItem('deckSettings');
          if (savedSettings) {
            const parsed = JSON.parse(savedSettings);
            if (parsed.sources && Array.isArray(parsed.sources)) {
              sources = parsed.sources;
            }
          }
        } catch (e) {
          console.error('[DeckSmartLoader] Error reading settings:', e);
        }
      }

      console.log(`[DeckSmartLoader] Fetching 10 papers for query: "${randomQuery}" with sources:`, sources);

      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (session) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const response = await fetch('/api/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: randomQuery,
          maxResults: 10,
          sortBy,
          sources,
        }),
      });

      if (!response.ok) {
        console.error(`Failed to fetch papers for query "${randomQuery}"`);
        return;
      }

      const data = await response.json();
      const newPapers = data.papers || [];

      // Deduplicate: only add papers we haven't seen
      const uniqueNewPapers = newPapers.filter((p: ArxivPaper) => !seenPaperIds.has(p.id));

      if (uniqueNewPapers.length > 0) {
        setPapers(prev => [...prev, ...uniqueNewPapers]);
        setSeenPaperIds(prev => {
          const newSet = new Set(prev);
          uniqueNewPapers.forEach((p: ArxivPaper) => newSet.add(p.id));
          return newSet;
        });

        // Track impressions for authenticated users to prevent showing same papers again
        if (session) {
          console.log(`[DeckSmartLoader] Tracking ${uniqueNewPapers.length} impressions for authenticated user`);

          // Track all papers in parallel (fire and forget)
          Promise.all(
            uniqueNewPapers.map((paper: ArxivPaper) =>
              fetch('/api/impressions', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  paperId: paper.id,
                  paper
                }),
              }).catch(err => console.error(`Failed to track impression for paper ${paper.id}:`, err))
            )
          ).then(() => {
            console.log(`[DeckSmartLoader] Successfully tracked ${uniqueNewPapers.length} impressions`);
          });
        }
      }

      // Mark this query as used
      setUsedQueries(prev => new Set(prev).add(randomQuery));

      console.log(`[DeckSmartLoader] Added ${uniqueNewPapers.length} new papers, total: ${papers.length + uniqueNewPapers.length}`);
    } catch (error) {
      console.error(`Error fetching papers for query "${randomQuery}":`, error);
    } finally {
      setIsFetchingMore(false);
      setIsInitialLoading(false);
    }
  }, [queries, usedQueries, seenPaperIds, papers.length, isFetchingMore, sortBy]);

  // Get current index for this deck
  const getCurrentIndex = useCallback(() => {
    return deckIndicesRef.current.get(deckId) || 0;
  }, [deckId]);

  // Update index for current deck
  const updateCurrentIndex = useCallback((newIndex: number) => {
    deckIndicesRef.current.set(deckId, newIndex);
  }, [deckId]);

  // Save cache whenever state changes (but only for the current deck)
  useEffect(() => {
    if (papers.length > 0 && loadedDeckId === deckId) {
      const currentIndex = getCurrentIndex();
      console.log(`[DeckSmartLoader] Saving cache for deck ${deckId} with ${papers.length} papers at index ${currentIndex}`);
      saveCache(deckId, {
        papers,
        currentIndex,
        usedQueries,
        seenPaperIds,
      });
    }
  }, [papers, usedQueries, seenPaperIds, deckId, loadedDeckId, saveCache, getCurrentIndex]);

  // Load deck when deckId changes
  useEffect(() => {
    // Only reload if the deck has actually changed
    if (loadedDeckId === deckId) {
      console.log(`[DeckSmartLoader] Deck ${deckId} already loaded, skipping`);
      return;
    }

    console.log(`[DeckSmartLoader] Switching to deck ${deckId}`);

    // Async function to handle cache loading with filtering
    const loadDeck = async () => {
      // Check if we have cached data for this deck
      const cached = getCache(deckId);

      if (cached) {
        // Filter cached papers to remove ones user has swiped
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();

        let filteredPapers = cached.papers;

        if (user) {
          // Get all interactions (papers user has swiped)
          const { data: interactions } = await supabase
            .from('interactions')
            .select('paper_id')
            .eq('user_id', user.id);

          const swipedPaperIds = interactions?.map(i => i.paper_id) || [];

          // Filter out swiped papers from cache
          filteredPapers = cached.papers.filter(p => !swipedPaperIds.includes(p.id));

          console.log(`[DeckSmartLoader] Filtered ${cached.papers.length - filteredPapers.length} swiped papers from cache`);
        }

        if (filteredPapers.length > 0) {
          // Restore from cache with filtered papers
          console.log(`[DeckSmartLoader] Restored ${filteredPapers.length} papers from cache for deck ${deckId} at index ${cached.currentIndex}`);
          setPapers(filteredPapers);
          setUsedQueries(cached.usedQueries);
          setSeenPaperIds(cached.seenPaperIds);
          // Store the index in our per-deck map
          deckIndicesRef.current.set(deckId, cached.currentIndex);
          setIsInitialLoading(false);
          setLoadedDeckId(deckId);
        } else {
          // All cached papers were swiped, fetch fresh data
          console.log(`[DeckSmartLoader] All cached papers were swiped, fetching fresh data`);
          setPapers([]);
          setUsedQueries(new Set());
          setSeenPaperIds(new Set());
          deckIndicesRef.current.set(deckId, 0);
          setIsInitialLoading(true);
          setLoadedDeckId(deckId);
          fetchNextBatch();
        }
      } else {
        // Reset state and fetch fresh data
        console.log(`[DeckSmartLoader] No cache found for deck ${deckId}, fetching fresh data with queries:`, queries);
        setPapers([]);
        setUsedQueries(new Set());
        setSeenPaperIds(new Set());
        // Initialize index to 0 for this deck
        deckIndicesRef.current.set(deckId, 0);
        setIsInitialLoading(true);
        setLoadedDeckId(deckId);

        // Fetch initial batch
        fetchNextBatch();
      }
    };

    loadDeck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]); // Only re-run when deckId changes

  // Custom Deck component that fetches more when running low
  const DeckWithAutoFetch = useCallback(() => {
    const currentIndex = getCurrentIndex();
    return (
      <Deck
        initialPapers={papers}
        initialIndex={currentIndex}
        onIndexChange={(newIndex: number) => {
          updateCurrentIndex(newIndex);
        }}
        onLowPapers={() => {
          // Fetch more when we have fewer than 5 papers left
          if (papers.length < 5 && !isFetchingMore) {
            console.log('[DeckSmartLoader] Running low on papers, fetching more...');
            fetchNextBatch();
          }
        }}
      />
    );
  }, [papers, isFetchingMore, fetchNextBatch, getCurrentIndex, updateCurrentIndex]);

  if (isInitialLoading) {
    return (
      <div className="flex-1 overflow-hidden flex items-center justify-center bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50 dark:from-gray-900 dark:via-gray-900 dark:to-gray-900">
        <div className="text-center space-y-6 px-4">
          {/* Animated Icon */}
          <div className="relative inline-block">
            <div className="absolute inset-0 bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 rounded-full blur-xl opacity-50 animate-pulse"></div>
            <div className="relative w-20 h-20 bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 rounded-full flex items-center justify-center animate-bounce">
              <Sparkles className="w-10 h-10 text-white animate-spin" style={{ animationDuration: '3s' }} />
            </div>
          </div>

          {/* Loading Message */}
          <div className="space-y-2">
            <h2 className="text-2xl font-bold bg-gradient-to-r from-pink-600 via-purple-600 to-blue-600 bg-clip-text text-transparent">
              Curating your first papers...
            </h2>
            <div className="flex items-center justify-center gap-1.5">
              <div className="w-2 h-2 bg-pink-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>

          {/* Progress Indicator */}
          <div className="w-64 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden mx-auto">
            <div className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-blue-500 animate-loadingBar"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden animate-slideUpFadeIn relative">
      <DeckWithAutoFetch />

      {/* Fetching indicator */}
      {isFetchingMore && (
        <div className="absolute top-4 right-4 z-50 bg-white dark:bg-gray-800 rounded-full px-4 py-2 shadow-lg border border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-purple-500 animate-spin" style={{ animationDuration: '2s' }} />
            <span className="text-sm text-gray-600 dark:text-gray-300">
              Finding more papers...
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
