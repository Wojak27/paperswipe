'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ExternalLink, GitBranch, Bot, ChevronDown, ChevronUp, Check } from 'lucide-react';
import Image from 'next/image';
import { DBPaper } from '@/lib/papers';
import { extractRepositoryLinks, getRepoDisplayName } from '@/lib/extractRepositoryLinks';
import AuthGateModal from './AuthGateModal';
import PaperPdfViewer from './PaperPdfViewer';
import PaperPreviewCard from './PaperPreviewCard';
import { PDFCacheProvider } from '@/lib/pdfCache';
import { createClient } from '@/lib/supabase/client';

interface PaperPageClientProps {
  paper: DBPaper;
}

export default function PaperPageClient({ paper }: PaperPageClientProps) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [interactionStatus, setInteractionStatus] = useState<'none' | 'hot' | 'bookmark'>('none');
  const [isLoading, setIsLoading] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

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

  // Listen for auth state changes
  useEffect(() => {
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session) {
        setIsAuthenticated(true);
        setShowAuthModal(false);

        // Automatically add to hot after successful auth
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
  }, [paper.id]);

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

      {/* Interested Button */}
      <div className="mb-6">
        <Button
          onClick={handleShowInterest}
          disabled={isLoading || interactionStatus !== 'none'}
          className={`
            w-full sm:w-auto h-[80px] px-8
            ${interactionStatus !== 'none'
              ? 'bg-green-500 hover:bg-green-600 text-white border-0'
              : 'bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl border-0'
            }
            transition-all rounded-xl
          `}
        >
          {getInterestButtonContent()}
        </Button>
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

      {/* PDF Preview */}
      <div className="mb-6 border-t pt-6">
        <button
          onClick={() => setShowPdfPreview(!showPdfPreview)}
          className="flex items-center justify-between w-full text-left mb-4"
        >
          <h2 className="font-semibold text-lg">PDF Preview</h2>
          {showPdfPreview ? (
            <ChevronUp className="w-5 h-5 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-5 h-5 text-muted-foreground" />
          )}
        </button>

        {showPdfPreview && (
          <div className="border rounded-lg overflow-hidden bg-muted/20">
            <PDFCacheProvider>
              <PaperPdfViewer
                paper={{
                  id: paper.id,
                  title: paper.title,
                  authors: paper.authorships.map(a => a.author.display_name),
                  pdf_url: paper.best_oa_location?.pdf_url || '',
                  abstract: paper.abstract,
                  published_at: paper.publication_date,
                  categories: paper.topics.map(t => t.field.display_name),
                }}
              />
            </PDFCacheProvider>
          </div>
        )}

        {!showPdfPreview && (
          <p className="text-sm text-muted-foreground">
            Click to preview the PDF directly in your browser
          </p>
        )}
      </div>

      {/* External Links */}
      <div className="flex gap-3 pt-4">
        <Button asChild size="lg">
          <a href={paper.best_oa_location?.pdf_url || ''} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-4 h-4 mr-2" />
            View PDF
          </a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href={paper.primary_location?.landing_page_url || ''} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-4 h-4 mr-2" />
            Publication Page
          </a>
        </Button>
      </div>

      {/* Auth Modal */}
      <AuthGateModal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
      />
    </>
  );
}
