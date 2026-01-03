'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { ExternalLink, Trash2, FolderPlus, Share2, Tag as TagIcon } from 'lucide-react';
import Link from 'next/link';
import { timeAgo } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';
import BookmarkDialog from './BookmarkDialog';
import TagSelector from './TagSelector';
import { TagList } from './TagChip';
import { UserTag } from '@/lib/types/tags';
import { UserSavedDBPaper } from './HotPapersList';

interface BookmarkedPapersListProps {
  papers: UserSavedDBPaper[];
}

export default function BookmarkedPapersList({ papers: initialPapers }: BookmarkedPapersListProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<UserSavedDBPaper | null>(null);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [selectedPaperForTags, setSelectedPaperForTags] = useState<UserSavedDBPaper | null>(null);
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
        // Delete the interaction after successfully adding to project
        const deleteResponse = await fetch(`/api/interactions/${selectedPaper.id}`, {
          method: 'DELETE',
        });

        if (deleteResponse.ok) {
          const data = await deleteResponse.json();
          if (data.quota) {
            setQuota(data.quota.rights_used, data.quota.bookmarks_used, data.quota.subscription_tier);
          }

          // Remove paper from UI
          setPapers(prev => prev.filter(p => p.id !== selectedPaper.id));
        }

        showToast({
          message: 'Paper added to project',
          type: 'success',
        });
        setShowBookmarkDialog(false);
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

  const handleShare = async (paper: UserSavedDBPaper) => {
    // Use our own URL for the paper 
    const paperUrl = `${process.env.NEXT_PUBLIC_APP_URL}/paper/${paper.id}`;
    const shareText = `${paper.title}\n\n${paperUrl}`;

    try {
      // Try native share API first (mobile/modern browsers)
      if (navigator.share) {
        await navigator.share({
          title: paper.title,
          text: shareText,
          url: paperUrl,
        });
        showToast({
          message: 'Shared successfully',
          type: 'success',
        });
      } else {
        // Fallback to clipboard
        await navigator.clipboard.writeText(shareText);
        showToast({
          message: 'Link copied to clipboard',
          type: 'success',
        });
      }
    } catch (error) {
      // If user cancels share dialog, error is thrown but it's not really an error
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Error sharing paper:', error);
        showToast({ message: 'Failed to share', type: 'error' });
      }
    }
  };

  const handleOpenTagSelector = (paper: UserSavedDBPaper) => {
    setSelectedPaperForTags(paper);
    setShowTagSelector(true);
  };

  const handleTagsSaved = (updatedTags: UserTag[]) => {
    if (!selectedPaperForTags) return;

    // Update the papers array with the new tags
    setPapers(prev =>
      prev.map(p =>
        p.id === selectedPaperForTags.id
          ? { ...p, tags: updatedTags }
          : p
      )
    );
  };

  const handleDelete = async (paper: UserSavedDBPaper) => {
    if (!confirm('Remove this paper from bookmarks? This cannot be undone.')) {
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
          message: 'Removed from bookmarks',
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
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <div className="text-center space-y-2">
          <h3 className="text-2xl font-semibold">🎉 Great job!</h3>
          <p className="text-muted-foreground">
            You've reviewed all your bookmarked papers
          </p>
        </div>
        <Button
          size="lg"
          onClick={() => window.location.href = '/deck'}
        >
          Find more papers
        </Button>
      </div>
    );
  }

  return (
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
              {paper.topics.map((topic) => topic.display_name).slice(0, 4).map((cat: string) => (
                <span
                  key={cat}
                  className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {cat}
                </span>
              ))}
            </div>

            {/* Tags */}
            {paper.tags && paper.tags.length > 0 && (
              <TagList tags={paper.tags} size="sm" maxTags={4} />
            )}

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2 flex-wrap">
              <Button asChild size="sm" variant="default" className="gap-1.5">
                {
                  paper.best_oa_location?.pdf_url ?
                  <a href={paper.best_oa_location?.pdf_url} target="_blank" rel="noopener noreferrer" className="flex items-center">
                  <ExternalLink className="w-3 h-3" />
                  PDF
                </a>:
                paper.primary_location?.landing_page_url ?
                <a href={paper.primary_location?.landing_page_url} target="_blank" rel="noopener noreferrer" className="flex items-center">
                  <ExternalLink className="w-3 h-3" />
                  Publishers Page
                </a> : ""

                }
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
                variant="outline"
                onClick={() => handleShare(paper)}
                className="gap-1.5"
              >
                <Share2 className="w-3 h-3" />
                Share
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleOpenTagSelector(paper)}
                className="gap-1.5"
              >
                <TagIcon className="w-3 h-3" />
                Tags
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handleDelete(paper)}
                disabled={deletingPaper === paper.id}
                className="gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-3 h-3" />
                Delete
              </Button>
              <span className="text-xs text-muted-foreground ml-auto">
                Saved {timeAgo(paper.saved_at)}
              </span>
            </div>
          </div>
        );
      })}
      {selectedPaper && (
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleProjectConfirm}
          paperTitle={selectedPaper.title}
        />
      )}

      {selectedPaperForTags && (
        <TagSelector
          open={showTagSelector}
          onClose={() => {
            setShowTagSelector(false);
            setSelectedPaperForTags(null);
          }}
          onTagsSaved={handleTagsSaved}
          paperId={selectedPaperForTags.id}
          paperTitle={selectedPaperForTags.title}
        />
      )}
    </div>
  );
}
