'use client';

import { useState } from 'react';
import { Button } from './ui/button';
import { ExternalLink, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { timeAgo } from '@/lib/time';
import { generateBadges, getBadgeClasses } from '@/lib/badges';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';

interface Paper {
  id: string;
  title: string;
  abstract?: string;
  authors: string[];
  categories: string[];
  pdf_url: string;
  code_url?: string;
  published_at?: string;
  saved_at: string;
}

interface BookmarkedPapersListProps {
  papers: Paper[];
}

export default function BookmarkedPapersList({ papers: initialPapers }: BookmarkedPapersListProps) {
  const [papers, setPapers] = useState(initialPapers);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();

  const handleDelete = async (paper: Paper) => {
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
    return <p className="text-muted-foreground">No bookmarked papers yet</p>;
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
              {paper.authors.slice(0, 3).join(', ')}
              {paper.authors.length > 3 && ` +${paper.authors.length - 3}`}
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
              {paper.categories.slice(0, 4).map((cat: string) => (
                <span
                  key={cat}
                  className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {cat}
                </span>
              ))}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3 pt-2 flex-wrap">
              <Button asChild size="sm" variant="default" className="gap-1.5">
                <a href={paper.pdf_url} target="_blank" rel="noopener noreferrer" className="flex items-center">
                  <ExternalLink className="w-3 h-3" />
                  PDF
                </a>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/paper/${paper.id}`}>Details</Link>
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
    </div>
  );
}
