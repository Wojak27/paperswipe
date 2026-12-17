'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ExternalLink, GitBranch, Bot, Check, FolderPlus, ArrowRight, Loader2, ChevronDown, ChevronUp, BookOpen, Layers } from 'lucide-react';
import Link from 'next/link';
import BookmarkDialog from './BookmarkDialog';
import DeckLimitModal from '@/components/swipe-deck/DeckLimitModal';
import { useToast } from '@/components/ui/toast';
import Image from 'next/image';
import { DBPaper } from '@/lib/papers';
import { extractRepositoryLinks } from '@/lib/extractRepositoryLinks';
import AuthGateModal from '@/components/authentication/AuthGateModal';
import PaperPreviewCard from './PaperPreviewCard';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/lib/store';
import { trackEvent } from '@/lib/clarity';

interface PaperPageClientProps {
  paper: DBPaper;
}

interface ReferenceWork {
  id: string;
  title: string;
  authors?: string;
  publication_year?: number;
  cited_by_count?: number;
  doi?: string;
}

const INITIAL_LOAD = 5;
const LOAD_MORE_COUNT = 10;

export default function PaperPageClient({ paper }: PaperPageClientProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [interactionStatus, setInteractionStatus] = useState<'none' | 'hot' | 'bookmark'>('none');
  const [isLoading, setIsLoading] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);
  const [isCreatingRefDeck, setIsCreatingRefDeck] = useState(false);
  const { showToast } = useToast();

  // Related papers state
  const [relatedPapers, setRelatedPapers] = useState<ReferenceWork[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);

  // References state (bottom section)
  const [references, setReferences] = useState<ReferenceWork[]>([]);
  const [loadingReferences, setLoadingReferences] = useState(false);
  const [referencesLoaded, setReferencesLoaded] = useState(0);
  const [referencesExpanded, setReferencesExpanded] = useState(true);

  // Track paper detail page view
  useEffect(() => {
    trackEvent('paper_detail_viewed');
  }, [paper.id]);

  // Extract repository links
  const repositoryLinks = extractRepositoryLinks(paper.abstract);

  // Build topic-based deck URL for "discover more" CTA
  const topicId = paper.primary_topic?.id?.replace('https://openalex.org/', '');
  const discoverUrl = topicId
    ? `/console/deck?queries=${encodeURIComponent(JSON.stringify([`topic:${topicId}`]))}&mode=new`
    : '/console/deck';

  // Build related works deck URL
  const relatedDeckUrl = paper.primary_topic
    ? `/console/deck?queries=${encodeURIComponent(JSON.stringify([`topic:${topicId}`]))}&mode=new`
    : '/console/deck';

  // Build references deck URL
  const paperShortId = paper.id?.replace('https://openalex.org/', '') || '';
  const refDeckUrl = `/console/deck?queries=${encodeURIComponent(JSON.stringify([`cited_by:${paperShortId}`]))}&mode=new`;

  // Fetch batch of works
  const fetchWorks = useCallback(async (ids: string[], offset: number, count: number): Promise<ReferenceWork[]> => {
    if (ids.length === 0) return [];
    const idsToFetch = ids.slice(offset, offset + count);
    if (idsToFetch.length === 0) return [];

    try {
      const response = await fetch('/api/works/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: idsToFetch }),
      });
      if (!response.ok) return [];
      const data = await response.json();
      return data.works || [];
    } catch {
      return [];
    }
  }, []);

  // Check interaction status when authenticated
  useEffect(() => {
    if (!isAuthenticated) return;

    const checkInteraction = async () => {
      try {
        const response = await fetch(`/api/interactions/${paper.id}`);
        if (response.ok) {
          const data = await response.json();
          setInteractionStatus(data.action || 'none');
        }
      } catch (error) {
        console.error('Error checking interaction status:', error);
      }
    };

    checkInteraction();
  }, [paper.id, isAuthenticated]);

  // Auto-add to hot when user signs in through the auth modal on this page
  useEffect(() => {
    if (!showAuthModal) return;

    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        setShowAuthModal(false);

        try {
          const response = await fetch('/api/interactions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              paperId: paper.id,
              action: 'hot',
            }),
          });

          if (response.ok) {
            setInteractionStatus('hot');
          }
        } catch (error) {
          console.error('Error adding to hot after auth:', error);
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [paper.id, showAuthModal]);

  // Load ALL related papers
  useEffect(() => {
    if (!paper.related_works || paper.related_works.length === 0) return;
    setLoadingRelated(true);
    fetchWorks(paper.related_works, 0, paper.related_works.length).then(works => {
      setRelatedPapers(works);
      setLoadingRelated(false);
    });
  }, [paper.related_works, fetchWorks]);

  // Load references
  useEffect(() => {
    if (!paper.referenced_works || paper.referenced_works.length === 0) return;
    if (!referencesExpanded) return;
    setLoadingReferences(true);
    fetchWorks(paper.referenced_works, 0, INITIAL_LOAD).then(works => {
      setReferences(works);
      setReferencesLoaded(INITIAL_LOAD);
      setLoadingReferences(false);
    });
  }, [paper.referenced_works, referencesExpanded, fetchWorks]);

  const loadMoreReferences = async () => {
    setLoadingReferences(true);
    const works = await fetchWorks(paper.referenced_works, referencesLoaded, LOAD_MORE_COUNT);
    setReferences(prev => [...prev, ...works]);
    setReferencesLoaded(prev => prev + LOAD_MORE_COUNT);
    setLoadingReferences(false);
  };

  const handlePaperClick = (shortId: string) => {
    router.push(`/paper/${shortId}`);
  };

  const handleAddToProject = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    setShowBookmarkDialog(true);
  };

  const handleCreateRelatedDeck = async () => {
    if (!paper.primary_topic) return;
    setIsCreatingDeck(true);
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: paper.primary_topic.display_name,
          queries: [`topic:${topicId}`],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`topic:${topicId}`]))}&mode=new`);
      } else {
        showToast({ message: 'Failed to create deck', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating deck:', error);
      showToast({ message: 'Failed to create deck', type: 'error' });
    } finally {
      setIsCreatingDeck(false);
    }
  };

  const handleCreateRefDeck = async () => {
    setIsCreatingRefDeck(true);
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `References: ${paper.title.replace(/<[^>]*>/g, '').slice(0, 60)}`,
          queries: [`cited_by:${paperShortId}`],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`cited_by:${paperShortId}`]))}&mode=new`);
      } else {
        showToast({ message: 'Failed to create deck', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating references deck:', error);
      showToast({ message: 'Failed to create deck', type: 'error' });
    } finally {
      setIsCreatingRefDeck(false);
    }
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!projectId) return;

    try {
      const interactionResponse = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          action: 'bookmark',
          paper: paper
        }),
      });

      if (interactionResponse.status === 402) {
        const data = await interactionResponse.json();
        if (data.reason === 'quota') {
          showToast({ message: "You've hit your bookmark limit for today", type: 'error' });
        }
        return;
      }

      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          paper: paper
        }),
      });

      if (response.ok) {
        showToast({
          message: 'Paper added to collection',
          type: 'success',
        });
        setInteractionStatus('bookmark');
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to add to collection',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add to collection', type: 'error' });
    }
  };

  const handleShowInterest = async () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }

    if (interactionStatus !== 'none') {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          action: 'hot',
          paper: paper,
        }),
      });

      if (response.ok) {
        setInteractionStatus('hot');
      } else {
        const errorData = await response.json();
        alert(errorData.error || 'Failed to add to Review');
      }
    } catch (error) {
      console.error('Error adding to hot:', error);
      alert('An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const getIconForRepoType = (type: string) => {
    switch (type) {
      case 'github':
        return <GitBranch className="w-4 h-4" />;
      case 'huggingface':
        return <Bot className="w-4 h-4" />;
      default:
        return <GitBranch className="w-4 h-4" />;
    }
  };

  const getRepoButtonStyle = (type: string) => {
    switch (type) {
      case 'github':
        return 'bg-[#24292e] hover:bg-[#1a1e22] text-white border-[#24292e]';
      case 'gitlab':
        return 'bg-[#fc6d26] hover:bg-[#e24329] text-white border-[#fc6d26]';
      case 'huggingface':
        return 'bg-[#FFD21E] hover:bg-[#FFC107] text-black border-[#FFD21E]';
      case 'bitbucket':
        return 'bg-[#0052CC] hover:bg-[#0747A6] text-white border-[#0052CC]';
      default:
        return 'bg-primary hover:bg-primary/90 text-primary-foreground';
    }
  };

  const getInterestButtonContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center gap-2">
          <Image
            src="/hot-paper-icon.ico"
            alt="Interested"
            width={32}
            height={32}
            className="brightness-0 invert animate-pulse"
          />
          <span className="font-bold text-sm uppercase tracking-wide">Adding...</span>
        </div>
      );
    }

    if (interactionStatus === 'hot') {
      return (
        <div className="flex flex-col items-center gap-2">
          <Check className="w-8 h-8" />
          <span className="font-bold text-sm uppercase tracking-wide">Added to Review</span>
        </div>
      );
    }

    if (interactionStatus === 'bookmark') {
      return (
        <div className="flex flex-col items-center gap-2">
          <Check className="w-8 h-8" />
          <span className="font-bold text-sm uppercase tracking-wide">Bookmarked</span>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-2">
        <Image
          src="/hot-paper-icon.ico"
          alt="Interested"
          width={32}
          height={32}
          className="brightness-0 invert"
        />
        <span className="font-bold text-sm uppercase tracking-wide">Interested</span>
      </div>
    );
  };

  const hasReferences = paper.referenced_works && paper.referenced_works.length > 0;

  return (
    <>
      <div>
        {/* Visual Paper Preview Card (includes related papers sidebar) */}
        <div className="mb-8">
          <PaperPreviewCard
            paper={paper}
            relatedPapers={relatedPapers}
            loadingRelated={loadingRelated}
            onCreateDeck={isAuthenticated && paper.primary_topic ? handleCreateRelatedDeck : undefined}
            isCreatingDeck={isCreatingDeck}
            deckUrl={!isAuthenticated && paper.primary_topic ? relatedDeckUrl : undefined}
          />
        </div>

        {/* Action Buttons */}
        <div className="mb-6">
          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleShowInterest}
              disabled={isLoading || interactionStatus !== 'none'}
              className={`
                h-[60px] px-8
                ${interactionStatus !== 'none'
                  ? 'bg-green-500 hover:bg-green-600 text-white border-0'
                  : 'bg-gradient-to-br from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 dark:from-slate-700 dark:to-slate-600 dark:hover:from-slate-600 dark:hover:to-slate-500 text-white shadow-lg hover:shadow-xl border-0'
                }
                transition-all rounded-xl
              `}
            >
              {getInterestButtonContent()}
            </Button>

            <Button
              onClick={handleAddToProject}
              disabled={interactionStatus === 'bookmark'}
              variant="outline"
              className="h-[60px] px-8 rounded-xl"
            >
              <div className="flex flex-col items-center gap-2">
                {interactionStatus === 'bookmark' ? (
                  <>
                    <Check className="w-8 h-8" />
                    <span className="font-bold text-sm uppercase tracking-wide">In Project</span>
                  </>
                ) : (
                  <>
                    <FolderPlus className="w-8 h-8" />
                    <span className="font-bold text-sm uppercase tracking-wide">Add to Project</span>
                  </>
                )}
              </div>
            </Button>
          </div>

          {interactionStatus === 'hot' && (
            <p className="text-sm text-muted-foreground mt-2">
              This paper has been added to your Review list. Visit{' '}
              <a href="/console/saved" className="underline hover:text-foreground">
                your saved papers
              </a>{' '}
              to review it.
            </p>
          )}
        </div>

        {/* Repository Links */}
        {repositoryLinks.length > 0 && (
          <div className="mb-6">
            <h2 className="font-semibold mb-3">Code & Resources</h2>
            <div className="flex flex-wrap gap-2">
              {repositoryLinks.map((repo, index) => (
                <a
                  key={index}
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors border ${getRepoButtonStyle(repo.type)}`}
                >
                  {getIconForRepoType(repo.type)}
                  {repo.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Discover More CTA */}
      <div className="mt-8 text-center bg-gradient-to-r from-slate-800/10 to-slate-700/10 dark:from-slate-700/10 dark:to-slate-600/10 border border-slate-200/50 dark:border-slate-700/30 rounded-xl p-8">
        <h3 className="text-xl font-bold text-foreground mb-2">Discover more papers like this</h3>
        <p className="text-muted-foreground mb-4 max-w-md mx-auto">
          {paper.primary_topic
            ? `Swipe through more ${paper.primary_topic.display_name} papers in the deck`
            : 'Swipe through related papers in your personalized deck'}
        </p>
        <Link
          href={discoverUrl}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 transition-all"
        >
          Start swiping — it&apos;s free
          <ArrowRight className="w-4 h-4" />
        </Link>
        <p className="text-xs text-muted-foreground mt-3">No sign-up required to browse</p>
      </div>

      {/* References Section (below CTA) */}
      {hasReferences && (
        <div className="mt-8 border-t border-border pt-6">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setReferencesExpanded(!referencesExpanded)}
              className="flex items-center gap-2"
            >
              <BookOpen className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold text-lg text-foreground">
                References
              </span>
              <span className="text-sm text-muted-foreground">
                ({paper.referenced_works.length})
              </span>
              {referencesExpanded ? (
                <ChevronUp className="h-5 w-5 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-5 w-5 text-muted-foreground" />
              )}
            </button>

            {isAuthenticated ? (
              <Button
                size="sm"
                variant="outline"
                onClick={handleCreateRefDeck}
                disabled={isCreatingRefDeck}
                className="gap-1.5 h-7 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300"
              >
                {isCreatingRefDeck ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Layers className="h-3 w-3" />
                )}
                Create Deck
              </Button>
            ) : (
              <Link
                href={refDeckUrl}
                className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 font-medium"
              >
                <Layers className="h-3 w-3" />
                Create Deck
              </Link>
            )}
          </div>

          {referencesExpanded && (
            <div className="mt-4 space-y-1">
              {loadingReferences && references.length === 0 ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  {references.map((work) => {
                    const shortId = work.id.replace('https://openalex.org/', '');
                    return (
                      <button
                        key={work.id}
                        onClick={() => handlePaperClick(shortId)}
                        className="group w-full text-left p-3 rounded-lg hover:bg-muted/50 transition-colors"
                      >
                        <p
                          className="text-sm font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors"
                          dangerouslySetInnerHTML={{ __html: work.title || 'Unknown title' }}
                        />
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                          {work.authors && (
                            <span className="truncate max-w-[250px]">{work.authors}</span>
                          )}
                          {work.publication_year && (
                            <span className="flex-shrink-0">{work.publication_year}</span>
                          )}
                          {work.cited_by_count !== undefined && work.cited_by_count > 0 && (
                            <span className="flex-shrink-0 text-primary">
                              {work.cited_by_count} citations
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}

                  {referencesLoaded < paper.referenced_works.length && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={loadMoreReferences}
                      disabled={loadingReferences}
                    >
                      {loadingReferences ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        `Load more (${paper.referenced_works.length - referencesLoaded} remaining)`
                      )}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Auth Modal */}
      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />

      {/* Bookmark Dialog */}
      <BookmarkDialog
        open={showBookmarkDialog}
        onClose={() => setShowBookmarkDialog(false)}
        onConfirm={handleProjectConfirm}
        paperTitle={paper.title}
      />

      {/* Deck Limit Modal */}
      <DeckLimitModal
        open={showDeckLimitModal}
        onClose={() => setShowDeckLimitModal(false)}
      />
    </>
  );
}
