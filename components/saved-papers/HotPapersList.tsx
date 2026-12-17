'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ExternalLink, FolderPlus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { timeAgo, timeRemaining, getTimeRemainingColor } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import BookmarkDialog from '@/components/paper-details/BookmarkDialog';
import { useToast } from '@/components/ui/toast';
import { useQuotaStore } from '@/lib/store';
import { DBPaper } from '@/lib/papers';

export interface UserSavedDBPaper extends DBPaper {
  saved_at: string;
}
interface HotPapersListProps {
  papers: UserSavedDBPaper[];
}

  


export default function HotPapersList({ papers: initialPapers }: HotPapersListProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<UserSavedDBPaper | null>(null);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();

  const handleAddToProject = (paper: UserSavedDBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper || !projectId) return;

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
        showToast({
          message: 'Paper added to collection',
          type: 'success',
        });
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

  const handleDelete = async (paper: UserSavedDBPaper) => {
    if (!confirm('Remove this paper from Review? This cannot be undone.')) {
      return;
    }

    setDeletingPaper(paper.id);

    try {
      const response = await fetch(`/api/interactions/${paper.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        const data = await response.json();

        // Update quota store
        if (data.quota) {
          setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
        }

        // Remove paper from UI
        setPapers(prev => prev.filter(p => p.id !== paper.id));

        showToast({
          message: 'Removed from Review',
          type: 'success',
        });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to remove',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('Error deleting paper:', error);
      showToast({ message: 'Failed to remove', type: 'error' });
    } finally {
      setDeletingPaper(null);
    }
  };

  if (papers.length === 0) {
    return <p className="text-muted-foreground">No review papers yet</p>;
  }

  return (
    <>
      <div className="space-y-4">
        {papers.map((paper) => {
          const badges = generateBadges(paper);

          return (
            <div
              key={paper.id}
              className="border border-border rounded-lg p-4 space-y-2"
            >
              <h3 className="font-semibold text-lg line-clamp-2">
                {paper.title}
              </h3>
              <p className="text-sm text-muted-foreground">
                {paper.authorships.map((authorship) => authorship.author.display_name).slice(0, 3).join(', ')}
                {paper.authorships.length > 3 && ` +${paper.authorships.length - 3}`}
              </p>

              {/* Badges */}
              {badges.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {badges.map((badge, idx) => (
                    <span key={idx} className={getBadgeClasses(badge.variant)}>
                      {badge.text}
                    </span>
                  ))}
                </div>
              )}

              {/* Categories */}
              <div className="flex flex-wrap gap-2">
                {paper.topics.map((topic) => topic.display_name).slice(0, 4).map((topic: string) => (
                  <span
                    key={topic}
                    className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                  >
                    {topic}
                  </span>
                ))}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-3 pt-2 flex-wrap">
                <Button asChild size="sm" variant="default" className="gap-1.5">
                  <a href={paper.best_oa_location?.pdf_url || ""} target="_blank" rel="noopener noreferrer" className="flex items-center">
                    <ExternalLink className="w-3 h-3" />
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
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleDelete(paper)}
                  disabled={deletingPaper === paper.id}
                  className="gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </Button>
                <span className="text-xs text-muted-foreground ml-auto flex items-center gap-2">
                  <span>Saved {timeAgo(paper.saved_at)}</span>
                  <span>•</span>
                  <span className={getTimeRemainingColor(paper.saved_at)}>
                    {timeRemaining(paper.saved_at)}
                  </span>
                </span>
              </div>
            </div>
          );
        })}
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
