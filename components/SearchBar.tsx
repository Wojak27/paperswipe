'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Search, X, Heart, FolderPlus, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useToast } from './ui/toast';
import BookmarkDialog from './BookmarkDialog';
import { DBPaper } from '@/lib/papers';

interface SearchBarProps {
  isExpanded?: boolean;
  onExpandChange?: (expanded: boolean) => void;
}

export default function SearchBar({ isExpanded: externalIsExpanded, onExpandChange }: SearchBarProps = {}) {
  // Detect desktop for auto-expand
  const [isDesktop, setIsDesktop] = useState(false);
  const [internalIsExpanded, setInternalIsExpanded] = useState(false);

  // Use external state if provided, otherwise use internal state
  const isExpanded = externalIsExpanded ?? internalIsExpanded;
  const setIsExpanded = (value: boolean) => {
    if (onExpandChange) {
      onExpandChange(value);
    } else {
      setInternalIsExpanded(value);
    }
  };
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DBPaper[]>([]);
  const [loading, setLoading] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<DBPaper | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  // Auto-expand on desktop (md breakpoint = 768px)
  useEffect(() => {
    const checkDesktop = () => {
      const desktop = window.innerWidth >= 768;
      setIsDesktop(desktop);
      // Always expand on desktop
      if (desktop) {
        setIsExpanded(true);
      }
    };

    checkDesktop();
    window.addEventListener('resize', checkDesktop);
    return () => window.removeEventListener('resize', checkDesktop);
  }, []);

  useEffect(() => {
    if (isExpanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isExpanded]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
        // On mobile, allow collapsing. On desktop, keep expanded
        if (!query && !isDesktop) {
          setIsExpanded(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [query, isDesktop]);

  useEffect(() => {
    const debounceTimer = setTimeout(() => {
      if (query.trim().length >= 2) {
        handleSearch();
        setShowResults(true);
      } else {
        setResults([]);
        setShowResults(false);
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [query]);

  const handleSearch = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data = await response.json();
      setResults(data.papers || []);
    } catch (error) {
      console.error('Search error:', error);
      showToast({
        message: 'Search failed',
        type: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddToHot = async (paper: DBPaper) => {
    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          action: 'hot',
          paper
        }),
      });

      if (response.status === 402) {
        const data = await response.json();
        if (data.reason === 'quota') {
          showToast({ message: "You've hit your hot limit for today", type: 'error' });
        }
        return;
      }

      if (response.ok) {
        showToast({
          message: 'Added to Hot',
          type: 'success',
        });
      }
    } catch (error) {
      console.error('Error adding to hot:', error);
      showToast({ message: 'Failed to add to hot', type: 'error' });
    }
  };

  const handleAddToProject = (paper: DBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper || !projectId) return;

    try {
      // First save the bookmark interaction
      const interactionResponse = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          action: 'bookmark',
          paper: selectedPaper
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
          paperId: selectedPaper.id,
          paper: selectedPaper
        }),
      });

      if (response.ok) {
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

  const handleClose = () => {
    // On desktop, just clear the search. On mobile, collapse
    if (!isDesktop) {
      setIsExpanded(false);
    }
    setShowResults(false);
    setResults([]);
    setQuery('');
  };

  return (
    <>
      <div ref={searchRef} className="relative flex items-center">
        <div
          className={`flex items-center gap-2 border border-border rounded-full transition-all duration-200 ${
            isExpanded ? 'w-[300px] bg-background px-3 py-1.5' : 'w-9'
          }`}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsExpanded(true)}
            className="h-6 w-6 flex-shrink-0 p-0 hover:bg-transparent"
          >
            <Search className="h-4 w-4" />
          </Button>

          {isExpanded && (
            <>
              <Input
                ref={inputRef}
                type="text"
                placeholder="Search papers..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="flex-1 h-7 border-0 px-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm"
              />
              {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground flex-shrink-0" />}
              <Button
                variant="ghost"
                size="icon"
                onClick={handleClose}
                className="h-6 w-6 flex-shrink-0 p-0 hover:bg-transparent"
              >
                <X className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>

        {/* Results Dropdown */}
        {showResults && results.length > 0 && (
          <div className="fixed top-14 left-1/2 -translate-x-1/2 w-[90vw] sm:w-[500px] max-h-[70vh] bg-background border border-border rounded-lg shadow-lg overflow-hidden z-50">
            <div className="overflow-y-auto max-h-[70vh]">
              <div className="divide-y divide-border">
                {results.map((paper) => (
                  <div key={paper.id} className="p-4 hover:bg-secondary/50 transition-colors">
                    <Link href={`/paper/${paper.id.replace('https://openalex.org/', '')}`} onClick={() => setShowResults(false)}>
                      <h3 className="font-semibold text-sm mb-2 line-clamp-2 hover:text-primary hover:underline cursor-pointer">
                        {paper.title}
                      </h3>
                    </Link>
                    <p className="text-xs text-muted-foreground mb-2">
                      {paper.authorships.map((authorship) => authorship.author.display_name).slice(0, 2).join(', ')}
                      {paper.authorships.length > 2 && ` +${paper.authorships.length - 2}`}
                    </p>
                    <div className="flex flex-wrap gap-1 mb-3">
                      {paper.topics.map((topic) => topic.display_name).slice(0, 3).map((topic) => (
                        <span
                          key={topic}
                          className="px-2 py-0.5 bg-secondary text-secondary-foreground text-xs rounded-full"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAddToHot(paper)}
                        className="gap-1.5 h-8 text-xs"
                      >
                        <Heart className="h-3 w-3" />
                        Add to Hot
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleAddToProject(paper)}
                        className="gap-1.5 h-8 text-xs"
                      >
                        <FolderPlus className="h-3 w-3" />
                        Add to Project
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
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
