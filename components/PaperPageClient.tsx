'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ExternalLink, GitBranch, Bot, Check, Loader2, FolderPlus } from 'lucide-react';
import Link from 'next/link';
import BookmarkDialog from './BookmarkDialog';
import { useToast } from './ui/toast';
import Image from 'next/image';
import { DBPaper } from '@/lib/papers';
import { extractRepositoryLinks } from '@/lib/extractRepositoryLinks';
import AuthGateModal from './AuthGateModal';
import PaperPreviewCard from './PaperPreviewCard';
import { createClient } from '@/lib/supabase/client';

interface PaperPageClientProps {
  paper: DBPaper;
}

interface RelatedPaper {
  id: string;
  title?: string | null;
  publication_date?: string;
  cited_by_count?: number;
  authorships?: { author: { display_name: string } }[];
}

export default function PaperPageClient({ paper }: PaperPageClientProps) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [interactionStatus, setInteractionStatus] = useState<'none' | 'hot' | 'bookmark'>('none');
  const [isLoading, setIsLoading] = useState(false);
  const [relatedPapers, setRelatedPapers] = useState<RelatedPaper[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const { showToast } = useToast();

  // Extract repository links
  const repositoryLinks = extractRepositoryLinks(paper.abstract);

  // Check authentication and interaction status
  useEffect(() => {
    const checkStatus = async () => {
      try {
        // Check if user is authenticated
        const authResponse = await fetch('/api/auth/status');
        const authData = await authResponse.json();
        setIsAuthenticated(authData.authenticated);

        // If authenticated, check interaction status for this paper
        if (authData.authenticated) {
          const interactionResponse = await fetch(`/api/interactions/${paper.id}`);
          if (interactionResponse.ok) {
            const interactionData = await interactionResponse.json();
            setInteractionStatus(interactionData.action || 'none');
          }
        }
      } catch (error) {
        console.error('Error checking status:', error);
        setIsAuthenticated(false);
      }
    };

    checkStatus();
  }, [paper.id]);

  // Listen for auth state changes - only auto-add when user signs in through auth modal
  useEffect(() => {
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session && showAuthModal) {
        // Only auto-add to hot if user just signed in through the auth modal
        setIsAuthenticated(true);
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

  // Fetch related papers
  useEffect(() => {
    const fetchRelatedPapers = async () => {
      if (!paper.related_works || paper.related_works.length === 0) return;

      setLoadingRelated(true);
      try {
        // Take first 5 related work IDs
        const relatedIds = paper.related_works.slice(0, 5);
        const ids = relatedIds.map(id => id.replace('https://openalex.org/', '')).join('|');

        // Note: Removed select parameter as OpenAlex can return incomplete data with select for multiple IDs
        const response = await fetch(`https://api.openalex.org/works?filter=ids.openalex:${ids}`);
        if (response.ok) {
          const data = await response.json();
          setRelatedPapers(data.results || []);
        }
      } catch (error) {
        console.error('Error fetching related papers:', error);
      } finally {
        setLoadingRelated(false);
      }
    };

    fetchRelatedPapers();
  }, [paper.related_works]);

  const handleAddToProject = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!projectId) return;

    try {
      // First save the bookmark interaction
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

      // Then add to the selected project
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
          message: 'Paper added to project',
          type: 'success',
        });
        setInteractionStatus('bookmark');
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to add to project',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add to project', type: 'error' });
    }
  };

  const handleShowInterest = async () => {
    // If not authenticated, show auth modal
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }

    // If already hot or bookmarked, do nothing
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
        // Show success message (you can add a toast here)
      } else {
        const errorData = await response.json();
        alert(errorData.error || 'Failed to add to Today\'s Hot');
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
          <span className="font-bold text-sm uppercase tracking-wide">Added to Hot</span>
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

  return (
    <>
      {/* Visual Paper Preview Card */}
      <div className="mb-8">
        <PaperPreviewCard paper={paper} />
      </div>

      {/* Action Buttons */}
      <div className="mb-6">
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={handleShowInterest}
            disabled={isLoading || interactionStatus !== 'none'}
            className={`
              h-[80px] px-8
              ${interactionStatus !== 'none'
                ? 'bg-green-500 hover:bg-green-600 text-white border-0'
                : 'bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 dark:from-pink-600 dark:to-rose-600 dark:hover:from-pink-700 dark:hover:to-rose-700 text-white shadow-lg hover:shadow-xl border-0'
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
            className="h-[80px] px-8 rounded-xl"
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
            This paper has been added to your Today's Hot list. Visit{' '}
            <a href="/me/saved" className="underline hover:text-foreground">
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

      {/* Related Papers */}
      {(relatedPapers.length > 0 || loadingRelated) && (
        <div className="mt-8 pt-6 border-t">
          <h2 className="font-semibold text-lg mb-4">Related Papers</h2>
          {loadingRelated ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading related papers...</span>
            </div>
          ) : (
            <div className="space-y-3">
              {relatedPapers.map((relatedPaper) => (
                <Link
                  key={relatedPaper.id}
                  href={`/paper/${relatedPaper.id.replace('https://openalex.org/', '')}`}
                  className="block p-4 border rounded-lg hover:bg-secondary/50 transition-colors"
                >
                  <h3 className="font-medium text-sm mb-1 line-clamp-2 hover:text-primary">
                    {relatedPaper.title || 'Untitled Paper'}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {relatedPaper.authorships?.slice(0, 2).map(a => a.author.display_name).join(', ')}
                    {(relatedPaper.authorships?.length ?? 0) > 2 && ` +${(relatedPaper.authorships?.length ?? 0) - 2}`}
                    {' · '}
                    {relatedPaper.cited_by_count?.toLocaleString() || 0} citations
                  </p>
                </Link>
              ))}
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
    </>
  );
}
