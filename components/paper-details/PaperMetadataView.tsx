'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ExternalLink, Loader2, Plus, Link } from 'lucide-react';
import { useToast } from '@/components/ui/toast';

interface PaperMetadata {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  abs_url: string;
  pdf_url: string;
}

interface PaperMetadataViewProps {
  citationId: string; // Can be arXiv ID, DOI, title, or author+year
  projectId: string;
  onClose?: () => void;
  onPaperAdded?: (paper: PaperMetadata) => void;
}

export default function PaperMetadataView({ citationId, projectId, onClose, onPaperAdded }: PaperMetadataViewProps) {
  const [paper, setPaper] = useState<PaperMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showExternalLinkInput, setShowExternalLinkInput] = useState(false);
  const [externalLink, setExternalLink] = useState('');
  const { showToast } = useToast();

  useEffect(() => {
    fetchPaperMetadata();
  }, [citationId]);

  const fetchPaperMetadata = async () => {
    setLoading(true);
    setError(null);

    try {
      // Try to fetch paper metadata from arXiv
      const response = await fetch(`/api/papers/resolve?query=${encodeURIComponent(citationId)}`);

      if (!response.ok) {
        throw new Error('Paper not found');
      }

      const data = await response.json();
      setPaper(data);
    } catch (err) {
      console.error('Error fetching paper metadata:', err);
      setError('Could not find paper on arXiv. This citation may reference a paper from another source.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToProject = async () => {
    if (!paper) return;

    setAdding(true);
    try {
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          paper: paper,
        }),
      });

      if (response.ok) {
        showToast({ message: 'Paper added to collection', type: 'success' });

        // Call the callback to update parent component state instead of full reload
        if (onPaperAdded) {
          onPaperAdded(paper);
          if (onClose) {
            onClose();
          }
        } else {
          // Fallback to reload if no callback provided
          window.location.reload();
        }
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({ message: errorData.error || 'Failed to add paper', type: 'error' });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add paper to collection', type: 'error' });
    } finally {
      setAdding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-primary" />
          <p className="text-muted-foreground">Loading paper metadata...</p>
        </div>
      </div>
    );
  }

  const handleAddExternalLink = () => {
    if (!externalLink.trim()) {
      showToast({ message: 'Please enter a valid URL', type: 'error' });
      return;
    }

    // Validate URL format
    try {
      new URL(externalLink);
    } catch {
      showToast({ message: 'Please enter a valid URL (e.g., https://example.com)', type: 'error' });
      return;
    }

    // Open the external link
    window.open(externalLink, '_blank');
    showToast({ message: 'Opening external link', type: 'success' });
  };

  if (error || !paper) {
    return (
      <div className="p-6 h-full flex flex-col">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center max-w-md">
            <h3 className="text-lg font-semibold mb-2">Citation Reference</h3>
            <p className="text-muted-foreground mb-4">
              {error || 'This citation could not be resolved to a paper.'}
            </p>
            <div className="bg-secondary/20 rounded-lg p-4 mb-4">
              <p className="text-sm font-mono break-all">{citationId}</p>
            </div>
            <p className="text-sm text-muted-foreground mb-6">
              This may be a reference to a paper title, author name, or identifier from another source.
            </p>

            {/* External Link Input */}
            {!showExternalLinkInput ? (
              <Button
                onClick={() => setShowExternalLinkInput(true)}
                variant="outline"
                className="w-full"
              >
                <Link className="h-4 w-4 mr-2" />
                Add External Link
              </Button>
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    type="url"
                    placeholder="https://doi.org/10.1162/neco.1997.9.8.1735"
                    value={externalLink}
                    onChange={(e) => setExternalLink(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleAddExternalLink();
                      }
                    }}
                    className="flex-1"
                    autoFocus
                  />
                  <Button onClick={handleAddExternalLink} size="sm">
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Open
                  </Button>
                </div>
                <Button
                  onClick={() => {
                    setShowExternalLinkInput(false);
                    setExternalLink('');
                  }}
                  variant="ghost"
                  size="sm"
                  className="w-full"
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>
        {onClose && (
          <Button onClick={onClose} variant="outline" className="mt-4">
            Back to Graph
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-3xl">
        {/* Title */}
        <h1 className="text-2xl font-bold mb-4">{paper.title}</h1>

        {/* Authors */}
        <div className="mb-4">
          <p className="text-sm text-muted-foreground">
            {paper.authors.join(', ')}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Published: {new Date(paper.published_at).toLocaleDateString()}
          </p>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-2 mb-4">
          {paper.categories.map((cat) => (
            <span
              key={cat}
              className="inline-flex items-center px-2 py-1 rounded-md bg-secondary text-xs"
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Abstract */}
        <div className="mb-6">
          <h2 className="text-sm font-semibold mb-2">Abstract</h2>
          <p className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">
            {paper.abstract}
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-4 border-t">
          <Button
            onClick={handleAddToProject}
            disabled={adding}
            className="flex-1"
          >
            {adding ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Adding...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 mr-2" />
                Add to Project
              </>
            )}
          </Button>

          <Button
            onClick={() => window.open(paper.abs_url, '_blank')}
            variant="outline"
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            View on arXiv
          </Button>
        </div>

        {onClose && (
          <Button onClick={onClose} variant="ghost" className="w-full mt-3">
            Back to Graph
          </Button>
        )}
      </div>
    </div>
  );
}
