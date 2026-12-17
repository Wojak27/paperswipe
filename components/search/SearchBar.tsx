'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, X, Hourglass, FolderPlus, Loader2, Library, Layers, Calendar, Quote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import BookmarkDialog from '@/components/paper-details/BookmarkDialog';
import DeckLimitModal from '@/components/swipe-deck/DeckLimitModal';
import { DBPaper } from '@/lib/papers';
import { MovingBorder } from '@/components/ui/moving-border';
import { trackEvent } from '@/lib/clarity';

interface SearchBarProps {
  isExpanded?: boolean;
  onExpandChange?: (expanded: boolean) => void;
  fullWidth?: boolean;
  /**
   * Where the bar lives. 'header' (default) is the compact pill in the top bar with
   * results centred under it; 'spotlight' is the large bar inside a centred dialog
   * with results dropping down from it.
   */
  placement?: 'header' | 'spotlight';
  /** Called when the user dismisses the bar (X button or Escape). */
  onClose?: () => void;
}

export default function SearchBar({ isExpanded: externalIsExpanded, onExpandChange, fullWidth, placement = 'header', onClose }: SearchBarProps = {}) {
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
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [creatingDeckId, setCreatingDeckId] = useState<string | null>(null);
  const [resultRevision, setResultRevision] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Aborts the in-flight search so a slow response for an older query can never
  // overwrite the results of a newer one.
  const searchAbortRef = useRef<AbortController | null>(null);
  const router = useRouter();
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
      // Don't close results when a dialog is open (portaled outside searchRef)
      if (showBookmarkDialog || showDeckLimitModal) return;

      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
        setQuery('');
        setResults([]);
        // On mobile, collapse
        if (!isDesktop) {
          setIsExpanded(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [query, isDesktop, showBookmarkDialog, showDeckLimitModal]);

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
    trackEvent('search_executed');
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    try {
      setLoading(true);
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error('Search failed');
      }

      const data = await response.json();
      if (controller.signal.aborted) return;
      setResults(data.papers || []);
      setResultRevision(r => r + 1);
    } catch (error) {
      // A newer search replaced this one; its own handler owns the UI state.
      if (controller.signal.aborted) return;
      console.error('Search error:', error);
      showToast({
        message: 'Search failed',
        type: 'error'
      });
    } finally {
      if (searchAbortRef.current === controller) {
        searchAbortRef.current = null;
        setLoading(false);
      }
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
          showToast({ message: "You've hit your review limit for today", type: 'error' });
        }
        return;
      }

      if (response.ok) {
        showToast({
          message: 'Added to Review',
          type: 'success',
        });
      }
    } catch (error) {
      console.error('Error adding to hot:', error);
      showToast({ message: 'Failed to add to review', type: 'error' });
    }
  };

  const handleAddToProject = (paper: DBPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper) return;

    try {
      // Save the bookmark interaction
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

      // If a project was selected, also add to the project
      if (projectId) {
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
          // Notify other components (e.g. ProjectDetailContent) about the new paper
          window.dispatchEvent(new CustomEvent('paper-added-to-project', {
            detail: { projectId, paper: selectedPaper },
          }));
        } else {
          const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
          showToast({
            message: errorData.error || 'Failed to add to project',
            type: 'error'
          });
        }
      } else {
        showToast({
          message: 'Paper bookmarked',
          type: 'success',
        });
      }
    } catch (error) {
      console.error('Error saving paper:', error);
      showToast({ message: 'Failed to save paper', type: 'error' });
    }
  };

  const handleClose = () => {
    // On desktop, just clear the search. On mobile, collapse
    if (!isDesktop) {
      setIsExpanded(false);
    }
    searchAbortRef.current?.abort();
    searchAbortRef.current = null;
    setLoading(false);
    setShowResults(false);
    setResults([]);
    setQuery('');
    onClose?.();
  };

  // A result was opened: hide the results and let the host close the bar.
  const dismissAfterNavigate = () => {
    setShowResults(false);
    setQuery('');
    onClose?.();
  };

  const handleCreateDeck = async (deckId: string, deckName: string) => {
    setCreatingDeckId(deckId);
    // Determine query format: search: prefix means keyword search, otherwise venue/source
    const deckQuery = deckId.startsWith('search:') ? deckId.replace('search:', '') : `source:${deckId}`;
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: deckName,
          queries: [deckQuery],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        dismissAfterNavigate();
        const mode = deckId.startsWith('search:') ? 'relevant' : 'new';
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([deckQuery]))}&mode=${mode}`);
      } else {
        showToast({ message: 'Failed to create deck', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating deck:', error);
      showToast({ message: 'Failed to create deck', type: 'error' });
    } finally {
      setCreatingDeckId(null);
    }
  };

  return (
    <>
      <div ref={searchRef} className={`relative flex items-center ${placement === 'spotlight' ? 'w-full' : ''}`}>
        {/* Animated border wrapper when loading */}
        <div
          className={`relative overflow-hidden bg-transparent ${loading && isExpanded ? 'p-[2px]' : ''} ${placement === 'spotlight' ? 'w-full shadow-2xl' : ''}`}
          style={{ borderRadius: '9999px' }}
        >
          {/* Moving border animation */}
          {loading && isExpanded && (
            <div className="absolute inset-0" style={{ borderRadius: '9999px' }}>
              <MovingBorder duration={2000} rx="50%" ry="50%">
                <div className="h-16 w-16 bg-[radial-gradient(#3b82f6_40%,transparent_60%)] opacity-80" />
              </MovingBorder>
            </div>
          )}

          {/* Search bar content */}
          <div
            className={`relative flex items-center gap-2 rounded-full transition-all duration-200 bg-background ${
              isExpanded
                ? `${fullWidth ? 'w-full' : 'w-[240px] sm:w-[300px]'} ${placement === 'spotlight' ? 'px-4 py-3' : 'px-3 py-1.5'} ${loading ? '' : 'border border-border'}`
                : 'w-9 border border-border'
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
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') handleClose();
                  }}
                  aria-label="Search papers"
                  className={`flex-1 border-0 px-0 focus-visible:ring-0 focus-visible:ring-offset-0 ${placement === 'spotlight' ? 'h-8 text-base' : 'h-7 text-sm'}`}
                />
                {/* Nothing to clear or collapse on an empty desktop header bar, so no X there. */}
                {(query || onClose || !isDesktop) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleClose}
                    aria-label={query ? 'Clear search' : 'Close search'}
                    className="h-6 w-6 flex-shrink-0 p-0 hover:bg-transparent"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Results Dropdown with Apple-like animation */}
        {showResults && (() => {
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

          const hasResults = venues.length > 0 || papers.length > 0;

          return (
            <div
              className={`${
                placement === 'spotlight'
                  ? 'absolute left-0 right-0 top-full mt-3 max-h-[52vh]'
                  : 'fixed top-[calc(var(--header-top,0px)+3.5rem)] left-1/2 -translate-x-1/2 w-[90vw] sm:w-[480px] md:w-[560px] lg:w-[620px] max-h-[70vh]'
              } bg-background/95 backdrop-blur-xl border border-border/50 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200`}
              style={{
                animationTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
              }}
            >
              {loading && !hasResults && (
                <div className="divide-y divide-border/50">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="p-4 space-y-2.5" style={{ animationDelay: `${i * 80}ms` }}>
                      {/* Title skeleton */}
                      <div className="h-4 rounded-md bg-muted/60 animate-pulse w-[85%]" />
                      <div className="h-4 rounded-md bg-muted/40 animate-pulse w-[60%]" />
                      {/* Source skeleton */}
                      <div className="h-6 rounded-full bg-muted/50 animate-pulse w-[45%]" />
                      {/* Meta row skeleton */}
                      <div className="flex items-center gap-3">
                        <div className="h-3.5 rounded-md bg-muted/40 animate-pulse w-[90px]" />
                        <div className="h-3.5 rounded-md bg-muted/40 animate-pulse w-[60px]" />
                      </div>
                      {/* Author skeleton */}
                      <div className="h-3 rounded-md bg-muted/30 animate-pulse w-[50%]" />
                    </div>
                  ))}
                </div>
              )}
              {!loading && !hasResults && results.length === 0 && (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Search className="h-8 w-8 mb-2 opacity-50" />
                  <p className="text-sm">No results found</p>
                </div>
              )}
              <div key={resultRevision} className="overflow-y-auto max-h-[70vh] animate-in fade-in duration-300">
                {/* Venues Section - extracted from paper results */}
                {venues.length > 0 && (
                  <>
                    <div className="px-4 py-2.5 bg-purple-50/80 dark:bg-purple-950/50 border-b border-purple-200/50 dark:border-purple-800/50 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300">
                        <Library className="h-4 w-4" />
                        <span className="text-xs font-semibold uppercase tracking-wide">Venues</span>
                      </div>
                    </div>
                    <div className="divide-y divide-border/50">
                      {venues.map((venue, index) => (
                        <div
                          key={venue.id}
                          className="p-4 hover:bg-purple-50/80 dark:hover:bg-purple-950/50 transition-all duration-200 animate-in fade-in slide-in-from-bottom-1"
                          style={{
                            animationDelay: `${index * 50}ms`,
                            animationFillMode: 'backwards',
                          }}
                        >
                          <div className="flex items-start gap-2">
                            <Library className="h-4 w-4 text-purple-600 dark:text-purple-400 mt-0.5 flex-shrink-0" />
                            <div className="flex-1">
                              <Link href={`/source/${venue.id}`} onClick={dismissAfterNavigate} className="group">
                                <h3 className="font-semibold text-sm line-clamp-2 group-hover:text-primary group-hover:underline cursor-pointer">
                                  {venue.name}
                                </h3>
                                <span className="text-xs text-purple-600 dark:text-purple-400 group-hover:text-primary flex items-center gap-1 mt-1">
                                  Explore papers →
                                </span>
                              </Link>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleCreateDeck(venue.id, venue.name);
                              }}
                              disabled={creatingDeckId === venue.id}
                              className="gap-1.5 h-7 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 flex-shrink-0"
                            >
                              {creatingDeckId === venue.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Layers className="h-3 w-3" />
                              )}
                              Create Deck
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Papers Section */}
                {papers.length > 0 && (
                  <>
                    <div className={`px-4 py-2.5 bg-muted/30 ${venues.length > 0 ? 'border-y' : 'border-b'} border-border/50 backdrop-blur-sm flex items-center justify-between`}>
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Papers</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleCreateDeck(`search:${query.trim()}`, query.trim());
                        }}
                        disabled={creatingDeckId === `search:${query.trim()}`}
                        className="gap-1.5 h-7 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 flex-shrink-0"
                      >
                        {creatingDeckId === `search:${query.trim()}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Layers className="h-3 w-3" />
                        )}
                        Create Deck
                      </Button>
                    </div>
                    <div className="divide-y divide-border/50">
                      {papers.map((paper, index) => (
                        <div
                          key={paper.id}
                          className="p-4 hover:bg-secondary/50 transition-all duration-200 animate-in fade-in slide-in-from-bottom-1"
                          style={{
                            animationDelay: `${(venues.length + index) * 50}ms`,
                            animationFillMode: 'backwards',
                          }}
                        >
                          <Link href={`/paper/${paper.id.replace('https://openalex.org/', '')}`} onClick={dismissAfterNavigate}>
                            <h3 className="font-semibold text-sm mb-2 line-clamp-2 hover:text-primary hover:underline cursor-pointer">
                              {paper.title}
                            </h3>
                          </Link>
                          {/* Source / venue — full-width row */}
                          {(() => {
                            const sourceName = paper.primary_location?.source?.display_name
                              || paper.primary_location?.raw_source_name
                              || paper.locations?.find((loc: any) => loc.source?.display_name || loc.raw_source_name)?.source?.display_name
                              || paper.locations?.find((loc: any) => loc.raw_source_name)?.raw_source_name;
                            if (!sourceName) return null;
                            const lower = sourceName.toLowerCase();
                            let colorClasses = 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
                            if (lower.includes('arxiv')) colorClasses = 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300';
                            else if (lower.includes('biorxiv')) colorClasses = 'bg-orange-100 text-blue-700 dark:bg-orange-900/50 dark:text-blue-300';
                            else if (lower.includes('medrxiv')) colorClasses = 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300';
                            else if (lower.includes('nature')) colorClasses = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300';
                            else if (lower.includes('science')) colorClasses = 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300';
                            else if (lower.includes('ieee') || lower.includes('cvpr') || lower.includes('iccv') || lower.includes('eccv') || lower.includes('icml') || lower.includes('neurips') || lower.includes('nips') || lower.includes('iclr') || lower.includes('aaai') || lower.includes('acl')) colorClasses = 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300';
                            else if (lower.includes('plos')) colorClasses = 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300';
                            else if (lower.includes('cell')) colorClasses = 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/50 dark:text-cyan-300';
                            else if (lower.includes('lancet') || lower.includes('bmj') || lower.includes('jama')) colorClasses = 'bg-pink-100 text-pink-700 dark:bg-pink-900/50 dark:text-pink-300';
                            return (
                              <div className={`inline-block px-2.5 py-1 mb-1.5 rounded-full text-[11px] font-medium truncate max-w-full ${colorClasses}`}>
                                {sourceName}
                              </div>
                            );
                          })()}
                          {/* Metadata row with actions on right */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-col gap-1 min-w-0">
                              {/* Date, citations, type */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {paper.publication_date && (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Calendar className="h-3 w-3" />
                                    {new Date(paper.publication_date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                                  </span>
                                )}
                                {paper.cited_by_count > 0 && (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Quote className="h-3 w-3" />
                                    {paper.cited_by_count >= 1000
                                      ? `${(paper.cited_by_count / 1000).toFixed(1).replace(/\.0$/, '')}k`
                                      : paper.cited_by_count} cited
                                  </span>
                                )}
                                {(() => {
                                  const rawType = paper.type_crossref || paper.type;
                                  if (!rawType || rawType === 'article') return null;
                                  const typeLabels: Record<string, string> = {
                                    'proceedings-article': 'Proceedings',
                                    'posted-content': 'Preprint',
                                    'preprint': 'Preprint',
                                    'book-chapter': 'Book Chapter',
                                    'book-section': 'Book Section',
                                    'book': 'Book',
                                    'dataset': 'Dataset',
                                    'dissertation': 'Dissertation',
                                    'report': 'Report',
                                    'peer-review': 'Peer Review',
                                    'journal-article': 'Journal',
                                    'edited-book': 'Edited Book',
                                    'reference-entry': 'Reference',
                                    'monograph': 'Monograph',
                                    'grant': 'Grant',
                                  };
                                  const label = typeLabels[rawType] || rawType.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                                  return (
                                    <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                                      {label}
                                    </span>
                                  );
                                })()}
                              </div>
                              {/* Authors */}
                              {paper.authorships?.length > 0 && (
                                <p className="text-xs text-muted-foreground truncate">
                                  {paper.authorships.map((authorship) => authorship.author.display_name).slice(0, 2).join(', ')}
                                  {paper.authorships.length > 2 && ` +${paper.authorships.length - 2}`}
                                </p>
                              )}
                              {/* Topic */}
                              {paper.topics?.[0] && (
                                <span className="inline-block w-fit px-2.5 py-0.5 bg-secondary/80 text-secondary-foreground text-xs rounded-full">
                                  {paper.topics[0].display_name}
                                </span>
                              )}
                            </div>
                            {/* Action buttons */}
                            <div className="flex gap-1.5 flex-shrink-0">
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleAddToHot(paper);
                                }}
                                className="group/hot inline-flex items-center h-8 text-xs rounded-full border border-border bg-background hover:bg-accent hover:scale-105 active:scale-95 transition-all duration-200 px-2.5 gap-1.5 md:px-2 md:gap-0"
                              >
                                <Hourglass className="h-3.5 w-3.5 flex-shrink-0" />
                                <span className="whitespace-nowrap md:w-0 md:overflow-hidden md:opacity-0 md:group-hover/hot:w-[60px] md:group-hover/hot:opacity-100 md:group-hover/hot:ml-1 transition-all duration-300 ease-out">
                                  Review
                                </span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleAddToProject(paper);
                                }}
                                className="group/proj inline-flex items-center h-8 text-xs rounded-full border border-border bg-background hover:bg-accent hover:scale-105 active:scale-95 transition-all duration-200 px-2.5 gap-1.5 md:px-2 md:gap-0"
                              >
                                <FolderPlus className="h-3.5 w-3.5 flex-shrink-0" />
                                <span className="whitespace-nowrap md:w-0 md:overflow-hidden md:opacity-0 md:group-hover/proj:w-[85px] md:group-hover/proj:opacity-100 md:group-hover/proj:ml-1 transition-all duration-300 ease-out">
                                  Add to Project
                                </span>
                              </button>
                            </div>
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

      <DeckLimitModal
        open={showDeckLimitModal}
        onClose={() => setShowDeckLimitModal(false)}
      />
    </>
  );
}
