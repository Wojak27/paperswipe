'use client';

import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Share2, Copy, Check, BookmarkPlus, Loader2 } from 'lucide-react';
import { useToast } from './ui/toast';
import { DBPaper } from '@/lib/papers';
import ReadingListPaperCard from './ReadingListPaperCard';
import ExportDropdown from './ExportDropdown';
import LoginPromptDialog from './LoginPromptDialog';

interface ReadingListData {
  readingList: {
    id: string;
    name: string;
    slug: string;
    createdAt: string;
    paperCount: number;
    author: {
      username: string | null;
      displayName: string | null;
    };
  };
  paperIds: string[];
}

interface ReadingListClientProps {
  data: ReadingListData;
  isAuthenticated: boolean;
}

export default function ReadingListClient({ data, isAuthenticated }: ReadingListClientProps) {
  const { readingList, paperIds } = data;
  const [papers, setPapers] = useState<DBPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [forking, setForking] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const { showToast } = useToast();

  // Fetch full paper data on mount
  useEffect(() => {
    const fetchPapers = async () => {
      if (paperIds.length === 0) {
        setLoading(false);
        return;
      }

      try {
        const fetchedPapers = await Promise.all(
          paperIds.map(async (id) => {
            // Remove the OpenAlex URL prefix if present
            const paperId = id.replace('https://openalex.org/', '');
            const response = await fetch(`/api/paper/${paperId}`);
            if (!response.ok) {
              console.error(`Failed to fetch paper ${paperId}`);
              return null;
            }
            return response.json();
          })
        );

        // Filter out any failed fetches
        setPapers(fetchedPapers.filter(Boolean) as DBPaper[]);
      } catch (error) {
        console.error('Error fetching papers:', error);
        showToast({ message: 'Failed to load some papers', type: 'error' });
      } finally {
        setLoading(false);
      }
    };

    fetchPapers();
  }, [paperIds, showToast]);

  const handleShare = async () => {
    const url = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: readingList.name,
          text: `Check out this reading list: ${readingList.name}`,
          url,
        });
      } catch {
        // User cancelled or share failed
      }
    } else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast({ message: 'Link copied to clipboard', type: 'success' });
    }
  };

  const handleFork = async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    setForking(true);
    try {
      const response = await fetch('/api/projects/fork', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceProjectId: readingList.id }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save');
      }

      const { project, paperCount } = await response.json();
      showToast({
        message: `Saved ${paperCount} papers to "${project.name}"`,
        type: 'success'
      });
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save reading list';
      showToast({
        message: errorMessage,
        type: 'error'
      });
    } finally {
      setForking(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">{readingList.name}</h1>
        <p className="text-muted-foreground mb-4">
          {(readingList.author.displayName || readingList.author.username) && (
            <>By {readingList.author.displayName || readingList.author.username}{' '}&bull;{' '}</>
          )}
          {readingList.paperCount} paper{readingList.paperCount !== 1 ? 's' : ''}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleShare}>
            {copied ? <Check className="w-4 h-4 mr-2" /> : <Share2 className="w-4 h-4 mr-2" />}
            {copied ? 'Copied!' : 'Share'}
          </Button>
          <Button onClick={handleFork} disabled={forking}>
            <BookmarkPlus className="w-4 h-4 mr-2" />
            {forking ? 'Saving...' : 'Save to My Projects'}
          </Button>
          <ExportDropdown
            projectId={readingList.id}
            isPublic={true}
            slug={readingList.slug}
          />
        </div>
      </div>

      {/* Papers List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : papers.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>This reading list is empty.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {papers.map((paper) => (
            <ReadingListPaperCard key={paper.id} paper={paper} />
          ))}
        </div>
      )}

      {/* Login Prompt Dialog */}
      <LoginPromptDialog
        open={showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
        title="Sign in to save"
        description="Create an account or sign in to save this reading list to your projects."
      />
    </div>
  );
}
