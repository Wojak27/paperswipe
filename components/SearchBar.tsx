'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Search, X, Heart, FolderPlus, Loader2, Library } from 'lucide-react';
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
        {showResults && results.length > 0 && (() => {
          // Non-paper types that should be treated as venues
          const venueTypes = ['proceedings', 'journal', 'repository', 'ebook-platform'];

          // Extract unique sources/venues from all results
          const sourcesMap = new Map<string, { id: string; name: string; count: number }>();
          results.forEach(paper => {
            // If the result itself is a proceedings/journal/venue type, add it as a venue
            if (venueTypes.includes(paper.type)) {
              // Try to get source info, or use the paper's title as the venue name
              const source = paper.primary_location?.source;
              if (source?.id && source?.display_name) {
                const sourceId = source.id.replace('https://openalex.org/', '');
                if (!sourcesMap.has(sourceId)) {
                  sourcesMap.set(sourceId, { id: sourceId, name: source.display_name, count: 99 }); // High count to prioritize
                }
              } else if (paper.title) {
                // No source, but it's a venue-type record - use its title and try to find source ID from locations
                const anySource = paper.locations?.find((loc: any) => loc.source?.id)?.source;
                if (anySource?.id) {
                  const sourceId = anySource.id.replace('https://openalex.org/', '');
                  if (!sourcesMap.has(sourceId)) {
                    sourcesMap.set(sourceId, { id: sourceId, name: anySource.display_name || paper.title, count: 99 });
                  }
                }
              }
            }
            // Also extract sources from regular papers
            const source = paper.primary_location?.source || paper.best_oa_location?.source;
            if (source?.id && source?.display_name) {
              const sourceId = source.id.replace('https://openalex.org/', '');
              if (sourcesMap.has(sourceId)) {
                sourcesMap.get(sourceId)!.count++;
              } else {
                sourcesMap.set(sourceId, { id: sourceId, name: source.display_name, count: 1 });
              }
            }
          });

          // Show venues that either:
          // 1. Appear multiple times in results, OR
          // 2. Have a name that matches the search query (case-insensitive)
          const queryLower = query.toLowerCase().trim();
          const venues = Array.from(sourcesMap.values())
            .filter(s => s.count >= 2 || s.name.toLowerCase().includes(queryLower) || queryLower.includes(s.name.toLowerCase().split(' ').slice(0, 3).join(' ')))
            .sort((a, b) => {
              // Prioritize venues that match the query
              const aMatches = a.name.toLowerCase().includes(queryLower) ? 1 : 0;
              const bMatches = b.name.toLowerCase().includes(queryLower) ? 1 : 0;
              if (aMatches !== bMatches) return bMatches - aMatches;
              return b.count - a.count;
            })
            .slice(0, 3);

          // Filter out non-paper types from papers list
          const papers = results.filter(paper => !venueTypes.includes(paper.type) && paper.type !== 'paratext');

          return (
            <div className="fixed top-14 left-1/2 -translate-x-1/2 w-[90vw] sm:w-[500px] max-h-[70vh] bg-background border border-border rounded-lg shadow-lg overflow-hidden z-50">
              <div className="overflow-y-auto max-h-[70vh]">
                {/* Venues Section - extracted from paper results */}
                {venues.length > 0 && (
                  <>
                    <div className="px-4 py-2 bg-purple-50 dark:bg-purple-950 border-b border-purple-200 dark:border-purple-800">
                      <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300">
                        <Library className="h-4 w-4" />
                        <span className="text-xs font-semibold uppercase tracking-wide">Venues</span>
                      </div>
                    </div>
                    <div className="divide-y divide-border">
                      {venues.map((venue) => (
                        <div key={venue.id} className="p-4 hover:bg-purple-50/50 dark:hover:bg-purple-950/50 transition-colors">
                          <div className="flex items-start gap-2">
                            <Library className="h-4 w-4 text-purple-600 dark:text-purple-400 mt-0.5 flex-shrink-0" />
                            <div className="flex-1">
                              <Link href={`/source/${venue.id}`} onClick={() => { setShowResults(false); setQuery(''); }} className="group">
                                <h3 className="font-semibold text-sm line-clamp-2 group-hover:text-primary group-hover:underline cursor-pointer">
                                  {venue.name}
                                </h3>
                                <span className="text-xs text-purple-600 dark:text-purple-400 group-hover:text-primary flex items-center gap-1 mt-1">
                                  Explore papers →
                                </span>
                              </Link>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Papers Section */}
                {papers.length > 0 && (
                  <>
                    {venues.length > 0 && (
                      <div className="px-4 py-2 bg-muted/50 border-y border-border">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Papers</span>
                      </div>
                    )}
                    <div className="divide-y divide-border">
                      {papers.map((paper) => (
                        <div key={paper.id} className="p-4 hover:bg-secondary/50 transition-colors">
                          <Link href={`/paper/${paper.id.replace('https://openalex.org/', '')}`} onClick={() => { setShowResults(false); setQuery(''); }}>
                            <h3 className="font-semibold text-sm mb-2 line-clamp-2 hover:text-primary hover:underline cursor-pointer">
                              {paper.title}
                            </h3>
                          </Link>
                          {paper.authorships?.length > 0 && (
                            <p className="text-xs text-muted-foreground mb-2">
                              {paper.authorships.map((authorship) => authorship.author.display_name).slice(0, 2).join(', ')}
                              {paper.authorships.length > 2 && ` +${paper.authorships.length - 2}`}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1 mb-3">
                            {paper.topics?.slice(0, 3).map((topic) => (
                              <span
                                key={topic.display_name}
                                className="px-2 py-0.5 bg-secondary text-secondary-foreground text-xs rounded-full"
                              >
                                {topic.display_name}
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
                  </>
                )}
              </div>
            </div>
          );
        })()}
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
