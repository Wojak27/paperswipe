'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import SimpleSwipeCard, { SimpleSwipeCardRef } from './SimpleSwipeCard';
import SwipeCard from './SwipeCard';
import BottomBar from './BottomBar';
import SwipeMeter from './SwipeMeter';
import AuthGateModal from './AuthGateModal';
import DetailSheet from './DetailSheet';
import PaywallCard from './PaywallCard';
import BookmarkDialog from './BookmarkDialog';
import DeckSettings, { DeckSettingsType } from './DeckSettings';
import FeedModeToggle from './FeedModeToggle';
import { ArxivPaper } from '@/lib/arxiv';
import { useAuthStore, useQuotaStore } from '@/lib/store';
import { useToast } from '@/components/ui/toast';
import { PDFCacheProvider } from '@/lib/pdfCache';
import { useFeedMode, FeedMode } from '@/hooks/useFeedMode';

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
  const [paperToBookmark, setPaperToBookmark] = useState<ArxivPaper | null>(null);
  const [isLoadingPapers, setIsLoadingPapers] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [currentCategories, setCurrentCategories] = useState<string[]>([]);
  const cardRef = useRef<SimpleSwipeCardRef>(null);

  const { isAuthenticated } = useAuthStore();
  const { rightsUsed, rightsLimit, setQuota } = useQuotaStore();
  const { showToast } = useToast();
  const { mode: feedMode } = useFeedMode();
  const hasFetchedQuotaRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    // Fetch quota only once on mount
    if (!hasFetchedQuotaRef.current) {
      hasFetchedQuotaRef.current = true;
      fetchQuota(controller.signal);
    }

    // Check for pending hot action from localStorage
    const pendingHot = localStorage.getItem('pendingHot');
    if (pendingHot && isAuthenticated) {
      handleSwipe(pendingHot, 'hot', undefined, true);
      localStorage.removeItem('pendingHot');
    }

    return () => {
      controller.abort();
    };
  }, [isAuthenticated]);

  // Infinite loading: fetch more papers when running low
  useEffect(() => {
    const remainingPapers = papers.length - currentIndex;

    // If less than 3 papers remaining and not already loading, fetch more
    if (remainingPapers < 3 && !isLoadingMore && !showPaywall) {
      fetchMorePapers();
    }
  }, [currentIndex, papers.length, isLoadingMore, showPaywall]);

  const fetchQuota = async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/quota', { signal });
      if (signal?.aborted) return;
      const data = await response.json();
      setQuota(data.rights_used, data.bookmarks_used, data.subscription_tier);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Error fetching quota:', error);
    }
  };

  const fetchMorePapers = async () => {
    if (isLoadingMore) return;

    setIsLoadingMore(true);

    try {
      const params = new URLSearchParams();
      if (currentCategories.length > 0) {
        params.set('cats', currentCategories.join(','));
      }
      // Add feed mode parameter
      params.set('mode', feedMode);

      const response = await fetch(`/api/papers?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch more papers');
      }

      const data = await response.json();
      const newPapers = data.items || [];

      if (newPapers.length > 0) {
        // Append new papers, filtering out any duplicates
        setPapers(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const uniqueNew = newPapers.filter((p: ArxivPaper) => !existingIds.has(p.id));
          return [...prev, ...uniqueNew];
        });
      }
    } catch (error) {
      console.error('Error fetching more papers:', error);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleSwipe = useCallback(async (paperId: string, action: 'hot' | 'skip' | 'bookmark', paper?: ArxivPaper, skipAuth = false) => {
    // Skip actions should still be tracked to avoid showing the same paper
    if (!isAuthenticated && !skipAuth) {
      // Anonymous user: save to localStorage and show auth modal
      if (action === 'hot') {
        localStorage.setItem('pendingHot', paperId);
        showToast({ message: 'Saved locally — sign in to keep', type: 'info' });
        setShowAuthModal(true);
      }
      return;
    }

    // Make API call
    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId, action, paper }),
      });

      if (response.status === 402) {
        // Quota exceeded
        const data = await response.json();
        if (data.reason === 'quota') {
          setShowPaywall(true);
          showToast({ message: `You've hit your ${action === 'hot' ? 'hot' : 'bookmark'} limit for today`, type: 'error' });
        }
        return;
      }

      if (response.ok) {
        const data = await response.json();
        setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);

        // Dispatch streak update event
        if (data.streak) {
          window.dispatchEvent(new CustomEvent('streak-updated', {
            detail: { streak: data.streak }
          }));
        }

        // Dispatch hot-count increment event for Header
        if (action === 'hot') {
          window.dispatchEvent(new Event('hot-interaction-success'));
        }

        if (action !== 'skip') {
          showToast({
            message: action === 'hot' ? 'Added to Hot' : 'Bookmarked',
            type: 'success',
          });
        }
      }
    } catch (error) {
      console.error('Error saving interaction:', error);
      showToast({ message: 'Failed to save', type: 'error' });
    }
  }, [isAuthenticated, setQuota, showToast]);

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
      await handleSwipe(paperToBookmark.id, 'bookmark', paperToBookmark);

      // Then add to the selected project - pass full paper object
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paperToBookmark.id,
          paper: paperToBookmark
        }),
      });

      if (response.ok) {
        // Advance to next card
        setCurrentIndex(prev => prev + 1);

        showToast({
          message: 'Paper saved to project',
          type: 'success',
        });
      } else {
        // Handle error responses
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        console.error('Failed to save paper to project:', errorData);
        showToast({
          message: errorData.error || 'Failed to save to project',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error bookmarking paper:', error);
      showToast({ message: 'Failed to save to project', type: 'error' });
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

      // Build query params
      const params = new URLSearchParams();
      params.set('cats', settings.categories.join(','));
      params.set('mode', feedMode);

      // Fetch new papers based on settings
      const response = await fetch(`/api/papers?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch papers');
      }

      const data = await response.json();

      // Reset deck with new papers
      setPapers(data.items || []);
      setCurrentIndex(0);

      showToast({
        message: `Loaded ${data.items?.length || 0} papers`,
        type: 'success',
      });
    } catch (error) {
      console.error('Error fetching papers:', error);
      showToast({
        message: 'Failed to load papers',
        type: 'error',
      });
    } finally {
      setIsLoadingPapers(false);
    }
  };

  const handleFeedModeChange = async (newMode: FeedMode) => {
    setIsLoadingPapers(true);

    try {
      // Build query params with new mode
      const params = new URLSearchParams();
      if (currentCategories.length > 0) {
        params.set('cats', currentCategories.join(','));
      }
      params.set('mode', newMode);

      // Fetch new papers based on new mode
      const response = await fetch(`/api/papers?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch papers');
      }

      const data = await response.json();

      // Reset deck with new papers
      setPapers(data.items || []);
      setCurrentIndex(0);

      showToast({
        message: `Switched to ${newMode} mode`,
        type: 'success',
      });
    } catch (error) {
      console.error('Error fetching papers:', error);
      showToast({
        message: 'Failed to load papers',
        type: 'error',
      });
    } finally {
      setIsLoadingPapers(false);
    }
  };

  const canInteract = currentIndex < papers.length && !showPaywall;

  return (
    <PDFCacheProvider>
      <DeckSettings
        open={showSettings}
        onOpenChange={setShowSettings}
        onApply={handleSettingsApply}
      />

      <div className="relative w-full min-h-screen flex flex-col items-center px-2 sm:px-4 pt-10 pb-32 overflow-y-auto">
        {/* Feed Mode Toggle */}
        {isAuthenticated && (
          <div className="w-full max-w-2xl md:max-w-6xl lg:max-w-7xl mb-4 flex justify-center">
            <FeedModeToggle onModeChange={handleFeedModeChange} />
          </div>
        )}

        {isLoadingPapers && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-sm z-50">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground">Loading papers...</p>
            </div>
          </div>
        )}

        {showPaywall && (
          <PaywallCard />
        )}

        {!showPaywall && currentIndex < papers.length ? (
          <div className="relative w-full max-w-2xl md:max-w-6xl lg:max-w-7xl" style={{ minHeight: '600px' }}>
            {/* Render stack of 3 cards (current + 2 behind) */}
            {[2, 1, 0].map((offset) => {
              const index = currentIndex + offset;
              if (index >= papers.length) return null;

              const isTopCard = offset === 0;
              const zIndex = 30 - (offset * 10);
              const scale = 1 - (offset * 0.03);
              const translateY = offset * 12;

              return (
                <div
                  key={papers[index].id}
                  className={isTopCard ? "relative" : "absolute top-0 left-0 right-0"}
                  style={{
                    zIndex,
                    transform: !isTopCard ? `scale(${scale}) translateY(${translateY}px)` : undefined,
                    pointerEvents: isTopCard ? 'auto' : 'none',
                    transition: 'transform 0.3s ease-out',
                    minHeight: isTopCard ? 'auto' : '500px',
                    maxHeight:  'none',
                    overflow: !isTopCard ? 'hidden' : 'visible',
                  }}
                >
                  {isTopCard ? (
                    <SimpleSwipeCard
                      ref={cardRef}
                      key={papers[index].id}
                      onSwipeLeft={() => {
                        handleSwipe(papers[index].id, 'skip', papers[index]);
                        setCurrentIndex(prev => prev + 1);
                      }}
                      onSwipeRight={() => {
                        handleSwipe(papers[index].id, 'hot', papers[index]);
                        setCurrentIndex(prev => prev + 1);
                      }}
                    >
                      <SwipeCard
                        paper={papers[index]}
                        onDetail={() => handleDetailOpen(papers[index])}
                        loadPdf={true}
                      />
                    </SimpleSwipeCard>
                  ) : (
                    <SwipeCard
                      paper={papers[index]}
                      onDetail={() => {}}
                      loadPdf={false}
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

      <BottomBar
        onSkip={handleSkip}
        onHot={handleHot}
        onBookmark={handleBookmark}
        onSettings={() => setShowSettings(true)}
        disabled={!canInteract}
      />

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
    </PDFCacheProvider>
  );
}
