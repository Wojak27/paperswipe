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
import { ArxivPaper } from '@/lib/arxiv';
import { useAuthStore, useQuotaStore } from '@/lib/store';
import { useToast } from '@/components/ui/toast';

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
  const cardRef = useRef<SimpleSwipeCardRef>(null);

  const { isAuthenticated } = useAuthStore();
  const { rightsUsed, rightsLimit, setQuota } = useQuotaStore();
  const { showToast } = useToast();

  useEffect(() => {
    // Fetch quota on mount
    fetchQuota();

    // Check for pending hot action from localStorage
    const pendingHot = localStorage.getItem('pendingHot');
    if (pendingHot && isAuthenticated) {
      handleSwipe(pendingHot, 'hot', true);
      localStorage.removeItem('pendingHot');
    }
  }, [isAuthenticated]);

  const fetchQuota = async () => {
    try {
      const response = await fetch('/api/quota');
      const data = await response.json();
      setQuota(data.rights_used, data.bookmarks_used);
    } catch (error) {
      console.error('Error fetching quota:', error);
    }
  };

  const handleSwipe = useCallback(async (paperId: string, action: 'hot' | 'skip' | 'bookmark', paper?: ArxivPaper, skipAuth = false) => {
    if (action === 'skip') {
      // Skip is always free
      return;
    }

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
        setQuota(data.quota.rights_used, data.quota.bookmarks_used);

        // Dispatch streak update event
        if (data.streak) {
          window.dispatchEvent(new CustomEvent('streak-updated', {
            detail: { streak: data.streak }
          }));
        }

        showToast({
          message: action === 'hot' ? 'Added to Hot' : 'Bookmarked',
          type: 'success',
        });
      }
    } catch (error) {
      console.error('Error saving interaction:', error);
      showToast({ message: 'Failed to save', type: 'error' });
    }
  }, [isAuthenticated, setQuota, showToast]);

  const handleSkip = () => {
    if (currentIndex < papers.length) {
      const paper = papers[currentIndex];
      // Trigger animation
      cardRef.current?.swipeLeft();
      // handleSwipe and setCurrentIndex will be called by the card's onSwipeLeft callback
      handleSwipe(paper.id, 'skip', paper);
    }
  };

  const handleHot = () => {
    if (currentIndex < papers.length) {
      const paper = papers[currentIndex];
      // Trigger animation
      cardRef.current?.swipeRight();
      // handleSwipe and setCurrentIndex will be called by the card's onSwipeRight callback
      handleSwipe(paper.id, 'hot', paper);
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

      // Then add to the selected project
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId: paperToBookmark.id }),
      });

      if (response.ok) {
        showToast({
          message: 'Paper saved to project',
          type: 'success',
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

  const canInteract = currentIndex < papers.length && !showPaywall;

  return (
    <>
      <div className="relative w-full h-full flex items-center justify-center p-4">
        {showPaywall && (
          <PaywallCard />
        )}

        {!showPaywall && currentIndex < papers.length ? (
          <div className="relative w-full max-w-2xl" style={{ height: '70vh' }}>
            {/* Render stack of 3 cards (current + 2 behind) */}
            {[2, 1, 0].map((offset) => {
              const index = currentIndex + offset;
              if (index >= papers.length) return null;

              const isTopCard = offset === 0;
              const zIndex = 30 - (offset * 10);
              const scale = 1 - (offset * 0.03);
              const translateY = offset * 8;

              return (
                <div
                  key={papers[index].id}
                  className="absolute inset-0"
                  style={{
                    zIndex,
                    transform: `scale(${scale}) translateY(${translateY}px)`,
                    pointerEvents: isTopCard ? 'auto' : 'none',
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
                      />
                    </SimpleSwipeCard>
                  ) : (
                    <SwipeCard
                      paper={papers[index]}
                      onDetail={() => {}}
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

      <div className="fixed top-16 left-0 right-0 flex justify-center z-10">
        <SwipeMeter />
      </div>

      <BottomBar
        onSkip={handleSkip}
        onHot={handleHot}
        onBookmark={handleBookmark}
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
    </>
  );
}
