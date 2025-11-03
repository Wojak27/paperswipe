'use client';

import { useState, useEffect, useCallback } from 'react';
import SimpleSwipeCard from './SimpleSwipeCard';
import SwipeCard from './SwipeCard';
import BottomBar from './BottomBar';
import SwipeMeter from './SwipeMeter';
import AuthGateModal from './AuthGateModal';
import DetailSheet from './DetailSheet';
import PaywallCard from './PaywallCard';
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

  const handleSwipe = useCallback(async (paperId: string, action: 'hot' | 'skip' | 'bookmark', skipAuth = false) => {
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
        body: JSON.stringify({ paperId, action }),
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
      // Trigger swipe programmatically
      handleSwipe(paper.id, 'skip');
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handleHot = () => {
    if (currentIndex < papers.length) {
      const paper = papers[currentIndex];
      handleSwipe(paper.id, 'hot');
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handleBookmark = () => {
    if (currentIndex < papers.length) {
      const paper = papers[currentIndex];
      handleSwipe(paper.id, 'bookmark');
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
          <div className="relative w-full max-w-md" style={{ height: '70vh' }}>
            {currentIndex < papers.length && (
              <SimpleSwipeCard
                key={papers[currentIndex].id}
                onSwipeLeft={() => {
                  handleSwipe(papers[currentIndex].id, 'skip');
                  setCurrentIndex(prev => prev + 1);
                }}
                onSwipeRight={() => {
                  handleSwipe(papers[currentIndex].id, 'hot');
                  setCurrentIndex(prev => prev + 1);
                }}
              >
                <SwipeCard
                  paper={papers[currentIndex]}
                  onDetail={() => handleDetailOpen(papers[currentIndex])}
                />
              </SimpleSwipeCard>
            )}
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
