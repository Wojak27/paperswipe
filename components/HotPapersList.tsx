'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { ExternalLink, FolderPlus } from 'lucide-react';
import Link from 'next/link';
import { timeAgo } from '@/lib/time';
import BookmarkDialog from './BookmarkDialog';
import { useToast } from './ui/toast';

interface Paper {
  id: string;
  title: string;
  authors: string[];
  categories: string[];
  pdf_url: string;
  saved_at: string;
}

interface HotPapersListProps {
  papers: Paper[];
}

export default function HotPapersList({ papers }: HotPapersListProps) {
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(null);
  const { showToast } = useToast();

  const handleAddToProject = (paper: Paper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string) => {
    if (!selectedPaper) return;

    try {
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          paper: selectedPaper
        }),
      });

      if (response.ok) {
        const data = await response.json();
        showToast({
          message: 'Paper added to project',
          type: 'success',
        });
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

  if (papers.length === 0) {
    return <p className="text-muted-foreground">No hot papers yet</p>;
  }

  return (
    <>
      <div className="space-y-4">
        {papers.map((paper) => (
          <div
            key={paper.id}
            className="border border-border rounded-lg p-4 space-y-2"
          >
            <h3 className="font-semibold text-lg line-clamp-2">
              {paper.title}
            </h3>
            <p className="text-sm text-muted-foreground">
              {paper.authors.slice(0, 3).join(', ')}
              {paper.authors.length > 3 && ` +${paper.authors.length - 3}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {paper.categories.slice(0, 4).map((cat: string) => (
                <span
                  key={cat}
                  className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {cat}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-3 pt-2 flex-wrap">
              <Button asChild size="sm" variant="default">
                <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-3 h-3 mr-1" />
                  PDF
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/paper/${paper.id}`}>Details</Link>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAddToProject(paper)}
                className="gap-1.5"
              >
                <FolderPlus className="w-3 h-3" />
                Add to Project
              </Button>
              <span className="text-xs text-muted-foreground ml-auto">
                Saved {timeAgo(paper.saved_at)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {selectedPaper && (
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleProjectConfirm}
          paperTitle={selectedPaper.title}
        />
      )}
    </>
  );
}
