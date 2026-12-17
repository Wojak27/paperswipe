'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, Quote, Library, Unlock, Lock, X, Heart, FolderPlus, Globe, Calendar, ChevronDown, FileText, ExternalLink, Layers, Loader2, ArrowRight } from 'lucide-react';
import Pagination from '@/components/shared-ui/Pagination';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import BookmarkDialog from '@/components/paper-details/BookmarkDialog';
import DeckLimitModal from '@/components/swipe-deck/DeckLimitModal';
import { useAuthStore } from '@/lib/store';

interface Source {
  id: string;
  displayName: string;
  worksCount: number;
  citedByCount: number;
  type?: string;
  isOa?: boolean;
  homepageUrl?: string;
}

interface Work {
  id: string;
  doi: string | null;
  title: string;
  abstract: string;
  publicationDate: string;
  publicationYear: number;
  citedByCount: number;
  openAccess: {
    is_oa: boolean;
    oa_status: string;
    oa_url?: string;
  } | null;
  primaryLocation: {
    source?: {
      display_name: string;
    };
    landing_page_url?: string;
    pdf_url?: string;
  } | null;
  authors: Array<{
    id: string;
    name: string;
    orcid?: string;
    institution?: string | null;
  }>;
  primaryTopic: {
    id: string;
    displayName: string;
  } | null;
}

interface TopicCount {
  id: string;
  name: string;
  count: number;
}

export interface SourcePageInitialData {
  source: Source | null;
  works: Work[];
  totalPages: number;
  totalCount: number;
}

export type { Source, Work };

export default function SourcePageClient({ initialData, sourceId }: { initialData: SourcePageInitialData; sourceId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { isAuthenticated } = useAuthStore();

  const [source] = useState<Source | null>(initialData.source);
  const [works, setWorks] = useState<Work[]>(initialData.works);
  const [allWorks, setAllWorks] = useState<Work[]>(initialData.works);
  const [loading] = useState(false);
  const [worksLoading, setWorksLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(new Set());
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState<Work | null>(null);
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);

  const shortId = sourceId?.replace('https://openalex.org/', '') || '';
  const browseUrl = `/console/deck?queries=${encodeURIComponent(JSON.stringify([`source:${shortId}`]))}&mode=new`;

  const handleAddToHot = async (work: Work) => {
    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: work.id,
          action: 'hot',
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
        showToast({ message: 'Added to Review', type: 'success' });
      }
    } catch (error) {
      console.error('Error adding to hot:', error);
      showToast({ message: 'Failed to add to review', type: 'error' });
    }
  };

  const handleAddToProject = (work: Work) => {
    setSelectedPaper(work);
    setShowBookmarkDialog(true);
  };

  const handleProjectConfirm = async (projectId: string | null) => {
    if (!selectedPaper || !projectId) return;

    try {
      const interactionResponse = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          action: 'bookmark',
        }),
      });

      if (interactionResponse.status === 402) {
        const data = await interactionResponse.json();
        if (data.reason === 'quota') {
          showToast({ message: "You've hit your bookmark limit for today", type: 'error' });
        }
        return;
      }

      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
        }),
      });

      if (response.ok) {
        showToast({ message: 'Paper added to collection', type: 'success' });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({ message: errorData.error || 'Failed to add to collection', type: 'error' });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add to collection', type: 'error' });
    }
  };

  const handleCreateDeck = async () => {
    if (!source) return;
    setIsCreatingDeck(true);
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: source.displayName,
          queries: [`source:${shortId}`],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`source:${shortId}`]))}&mode=new`);
      } else {
        showToast({ message: 'Failed to create deck', type: 'error' });
      }
    } catch (error) {
      console.error('Error creating deck:', error);
      showToast({ message: 'Failed to create deck', type: 'error' });
    } finally {
      setIsCreatingDeck(false);
    }
  };

  // Only fetch works on page change (page 1 data comes from server)
  useEffect(() => {
    if (page === 1) return; // Skip page 1 — already have initial data

    async function fetchWorks() {
      if (!shortId) return;

      setWorksLoading(true);
      try {
        const response = await fetch(`/api/entities/source/${shortId}/works?page=${page}&per_page=50`);
        if (response.ok) {
          const data = await response.json();
          setWorks(data.works);
          setTotalPages(data.meta.totalPages);
          setTotalCount(data.meta.count);

          // Accumulate all works for topic extraction (first few pages)
          if (page <= 3) {
            setAllWorks(prev => {
              const existingIds = new Set(prev.map(w => w.id));
              const newWorks = data.works.filter((w: Work) => !existingIds.has(w.id));
              return [...prev, ...newWorks];
            });
          }
        }
      } catch (error) {
        console.error('Error fetching works:', error);
      } finally {
        setWorksLoading(false);
      }
    }

    fetchWorks();
  }, [shortId, page]);

  // Extract unique years from all fetched works
  const years = useMemo(() => {
    const yearSet = new Set<number>();
    allWorks.forEach(work => {
      if (work.publicationYear) {
        yearSet.add(work.publicationYear);
      }
    });
    return Array.from(yearSet).sort((a, b) => b - a); // Most recent first
  }, [allWorks]);

  // Extract unique topics from all fetched works
  const topics = useMemo(() => {
    const topicMap = new Map<string, TopicCount>();

    allWorks.forEach(work => {
      if (work.primaryTopic?.id && work.primaryTopic?.displayName) {
        const id = work.primaryTopic.id;
        if (topicMap.has(id)) {
          topicMap.get(id)!.count++;
        } else {
          topicMap.set(id, {
            id,
            name: work.primaryTopic.displayName,
            count: 1,
          });
        }
      }
    });

    return Array.from(topicMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 15); // Show top 15 topics
  }, [allWorks]);

  // Filter works based on selected topics and year
  const filteredWorks = useMemo(() => {
    let filtered = works;

    if (selectedYear !== null) {
      filtered = filtered.filter(work => work.publicationYear === selectedYear);
    }

    if (selectedTopics.size > 0) {
      filtered = filtered.filter(work =>
        work.primaryTopic && selectedTopics.has(work.primaryTopic.id)
      );
    }

    return filtered;
  }, [works, selectedTopics, selectedYear]);

  const toggleTopic = (topicId: string) => {
    setSelectedTopics(prev => {
      const newSet = new Set(prev);
      if (newSet.has(topicId)) {
        newSet.delete(topicId);
      } else {
        newSet.add(topicId);
      }
      return newSet;
    });
  };

  const clearFilters = () => {
    setSelectedTopics(new Set());
    setSelectedYear(null);
  };

  const hasFilters = selectedTopics.size > 0 || selectedYear !== null;

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!source) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Source Not Found</h1>
          <p className="text-muted-foreground mb-4">The requested venue or journal could not be found.</p>
          <Link href="/console/deck" className="text-primary hover:underline">
            Back to Deck
          </Link>
        </div>
      </div>
    );
  }

  // Format source type for display
  const sourceTypeLabel = source.type ? source.type.charAt(0).toUpperCase() + source.type.slice(1) : 'Venue';

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {/* Source header */}
        <div className="bg-card border border-border border-l-4 border-l-teal-500 rounded-xl p-6 mb-8">
          <div className="flex items-start justify-between mb-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-lg bg-teal-100 dark:bg-teal-900/50">
                  <Library className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                </div>
                <span className="text-sm font-medium text-teal-600 dark:text-teal-400 bg-teal-100 dark:bg-teal-900/50 px-2 py-0.5 rounded">
                  {sourceTypeLabel}
                </span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-3">
                {source.displayName}
              </h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <BookOpen className="h-4 w-4" />
                  <span>{source.worksCount?.toLocaleString()} papers</span>
                </div>
                <div className="flex items-center gap-1">
                  <Quote className="h-4 w-4 text-amber-500" />
                  <span>{source.citedByCount?.toLocaleString()} citations</span>
                </div>
                {source.isOa && (
                  <span className="flex items-center gap-1 text-green-600 dark:text-green-400">
                    <Unlock className="h-4 w-4" />
                    Open Access
                  </span>
                )}
                {source.homepageUrl && (
                  <a
                    href={source.homepageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-primary hover:underline"
                  >
                    <Globe className="h-4 w-4" />
                    Website
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Filters */}
          {(years.length > 1 || topics.length > 0) && (
            <div className="mt-4 pt-4 border-t border-border space-y-4">
              {/* Year filter */}
              {years.length > 1 && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span className="font-medium">Year</span>
                  </div>
                  <div className="relative">
                    <select
                      value={selectedYear ?? ''}
                      onChange={(e) => setSelectedYear(e.target.value ? Number(e.target.value) : null)}
                      className="appearance-none bg-secondary text-secondary-foreground text-sm rounded-lg px-3 py-1.5 pr-8 cursor-pointer hover:bg-secondary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">All years</option>
                      {years.map(year => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                    <ChevronDown className="h-4 w-4 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                  </div>
                  {hasFilters && (
                    <button
                      onClick={clearFilters}
                      className="text-xs text-primary hover:underline flex items-center gap-1 ml-auto"
                    >
                      <X className="h-3 w-3" />
                      Clear filters
                    </button>
                  )}
                </div>
              )}

              {/* Topic filters */}
              {topics.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium text-muted-foreground">Filter by topic</span>
                    {hasFilters && years.length <= 1 && (
                      <button
                        onClick={clearFilters}
                        className="text-xs text-primary hover:underline flex items-center gap-1"
                      >
                        <X className="h-3 w-3" />
                        Clear filters
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {topics.map(topic => {
                      const isSelected = selectedTopics.has(topic.id);
                      return (
                        <button
                          key={topic.id}
                          onClick={() => toggleTopic(topic.id)}
                          className={`px-3 py-1.5 text-xs rounded-full transition-colors ${
                            isSelected
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                          }`}
                        >
                          {topic.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Swipe CTA */}
        <div className="bg-gradient-to-r from-slate-800/10 to-slate-700/10 dark:from-slate-700/10 dark:to-slate-600/10 border border-slate-200/50 dark:border-slate-700/30 rounded-xl p-6 mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Swipe papers from {source.displayName}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Browse {totalCount.toLocaleString()} papers in the swipe deck — no sign-up needed
              </p>
            </div>
            <div className="flex gap-3 flex-shrink-0">
              <Link
                href={browseUrl}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 transition-all text-sm"
              >
                Start swiping
                <ArrowRight className="w-4 h-4" />
              </Link>
              {isAuthenticated && totalCount > 20 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCreateDeck}
                  disabled={isCreatingDeck}
                  className="gap-2 h-10"
                >
                  {isCreatingDeck ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
                  Save as Deck
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Papers list */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">
            Papers in this {sourceTypeLabel.toLowerCase()}
            <span className="text-sm font-normal text-muted-foreground ml-2">
              {hasFilters
                ? `(${filteredWorks.length} of ${works.length} shown)`
                : `(${totalCount.toLocaleString()} total)`
              }
            </span>
          </h2>

          {worksLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : filteredWorks.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              {hasFilters
                ? 'No papers match the selected filters on this page. Try clearing filters or browsing other pages.'
                : `No papers found in this ${sourceTypeLabel.toLowerCase()}.`
              }
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {filteredWorks.map((work) => (
                  <div
                    key={work.id}
                    className="bg-card border border-border rounded-lg p-4 hover:border-primary/50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <Link
                          href={`/paper/${work.id}`}
                          className="text-lg font-semibold text-foreground hover:text-primary transition-colors line-clamp-2"
                          dangerouslySetInnerHTML={{ __html: work.title }}
                        />

                        <div className="flex flex-wrap items-center gap-2 mt-2 text-sm text-muted-foreground">
                          {work.authors.length > 0 && (
                            <span>
                              {work.authors.slice(0, 3).map((author, idx) => (
                                <span key={author.id}>
                                  <Link
                                    href={`/author/${author.id}`}
                                    className="hover:text-primary hover:underline"
                                  >
                                    {author.name}
                                  </Link>
                                  {idx < Math.min(2, work.authors.length - 1) ? ', ' : ''}
                                </span>
                              ))}
                              {work.authors.length > 3 && ` +${work.authors.length - 3} more`}
                            </span>
                          )}
                          {work.authors[0]?.institution && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[200px]">{work.authors[0].institution}</span>
                            </>
                          )}
                          {work.publicationYear && (
                            <>
                              <span>•</span>
                              <span>{work.publicationYear}</span>
                            </>
                          )}
                        </div>

                        {work.primaryTopic && (
                          <button
                            onClick={() => toggleTopic(work.primaryTopic!.id)}
                            className={`inline-block mt-2 text-xs px-2 py-0.5 rounded transition-colors ${
                              selectedTopics.has(work.primaryTopic.id)
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-primary/10 text-primary hover:bg-primary/20'
                            }`}
                          >
                            {work.primaryTopic.displayName}
                          </button>
                        )}

                        {work.abstract && (
                          <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                            {work.abstract}
                          </p>
                        )}

                        {/* Action buttons */}
                        <div className="flex flex-wrap gap-2 mt-3">
                          {/* PDF / Paper link */}
                          {(() => {
                            const pdfUrl = work.primaryLocation?.pdf_url || work.openAccess?.oa_url;
                            const landingUrl = work.primaryLocation?.landing_page_url || (work.doi ? `https://doi.org/${work.doi.replace('https://doi.org/', '')}` : null);

                            if (pdfUrl) {
                              return (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  asChild
                                  className="gap-1.5 h-8 text-xs"
                                >
                                  <a href={pdfUrl} target="_blank" rel="noopener noreferrer">
                                    <FileText className="h-3 w-3" />
                                    PDF
                                  </a>
                                </Button>
                              );
                            } else if (landingUrl) {
                              return (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  asChild
                                  className="gap-1.5 h-8 text-xs"
                                >
                                  <a href={landingUrl} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3 w-3" />
                                    View Paper
                                  </a>
                                </Button>
                              );
                            }
                            return null;
                          })()}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddToHot(work)}
                            className="gap-1.5 h-8 text-xs"
                          >
                            <Heart className="h-3 w-3" />
                            Review
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddToProject(work)}
                            className="gap-1.5 h-8 text-xs"
                          >
                            <FolderPlus className="h-3 w-3" />
                            Add to Project
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        <div className="flex items-center gap-1 text-amber-600 dark:text-amber-500 font-medium">
                          <Quote className="h-4 w-4 fill-current" />
                          <span>{work.citedByCount}</span>
                        </div>
                        {work.openAccess?.is_oa ? (
                          <span className="flex items-center gap-1 text-xs bg-green-500/10 text-green-700 dark:text-green-400 px-2 py-0.5 rounded">
                            <Unlock className="h-3 w-3" />
                            Open
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs bg-gray-500/10 text-gray-600 dark:text-gray-400 px-2 py-0.5 rounded">
                            <Lock className="h-3 w-3" />
                            Closed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} className="mt-8" />
            </>
          )}

          {/* Conversion banner for unauthenticated users */}
          {!isAuthenticated && (
            <div className="mt-12 text-center bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/30 dark:to-emerald-950/30 border border-teal-200 dark:border-teal-800 rounded-xl p-8">
              <h3 className="text-xl font-bold text-foreground mb-2">Discover papers tailored to you</h3>
              <p className="text-muted-foreground mb-4 max-w-md mx-auto">
                PaperSwipe learns what you like and surfaces the best papers. Start swiping — it&apos;s free.
              </p>
              <Link
                href="/console/deck"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 transition-all"
              >
                Start swiping — it&apos;s free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <p className="text-xs text-muted-foreground mt-3">No credit card required</p>
            </div>
          )}
        </div>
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
    </div>
  );
}
