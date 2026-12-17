'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { BookmarkPlus, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { DBPaper } from '@/lib/papers';
import ReadingListPaperCard from '@/components/saved-papers/ReadingListPaperCard';
import ExportDropdown from './ExportDropdown';
import LoginPromptDialog from '@/components/authentication/LoginPromptDialog';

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
  const [forking, setForking] = useState(false);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [paperLibraryMap, setPaperLibraryMap] = useState<Record<string, { projectNames: string[] }>>({});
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
        const validPapers = fetchedPapers.filter(Boolean) as DBPaper[];
        setPapers(validPapers);

        // Fetch library status for authenticated users
        if (isAuthenticated && validPapers.length > 0) {
          try {
            const workIds = validPapers.map((p) => p.id.replace('https://openalex.org/', ''));
            const statusRes = await fetch('/api/projects/paper-status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ workIds }),
            });
            if (statusRes.ok) {
              const { paperMap } = await statusRes.json();
              setPaperLibraryMap(paperMap || {});
            }
          } catch (err) {
            console.error('Error fetching paper library status:', err);
          }
        }
      } catch (error) {
        console.error('Error fetching papers:', error);
        showToast({ message: 'Failed to load some papers', type: 'error' });
      } finally {
        setLoading(false);
      }
    };

    fetchPapers();
  }, [paperIds, showToast, isAuthenticated]);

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
          <Button onClick={handleFork} disabled={forking}>
            <BookmarkPlus className="w-4 h-4 mr-2" />
            {forking ? 'Saving...' : 'Save to My Collections'}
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
            <ReadingListPaperCard
              key={paper.id}
              paper={paper}
              libraryProjects={paperLibraryMap[paper.id.replace('https://openalex.org/', '')]?.projectNames}
            />
          ))}
        </div>
      )}

      {/* Login Prompt Dialog */}
      <LoginPromptDialog
        open={showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
        title="Sign in to save"
        description="Create an account or sign in to save this reading list to your collections."
      />
    </div>
  );
}
