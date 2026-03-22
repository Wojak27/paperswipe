'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, BookOpen, Quote, Building2, Unlock, Lock, Layers, Loader2, GraduationCap, TrendingUp } from 'lucide-react';
import Pagination from '@/components/shared-ui/Pagination';
import { Button } from '@/components/ui/button';
import DeckLimitModal from '@/components/swipe-deck/DeckLimitModal';
import { useToast } from '@/components/ui/toast';
import { useAuthStore } from '@/lib/store';

export interface Author {
  id: string;
  displayName: string;
  worksCount: number;
  citedByCount: number;
  lastKnownInstitution?: string;
  lastKnownInstitutionCountry?: string;
  orcid?: string;
  hIndex?: number;
  i10Index?: number;
  meanCitedness?: number;
  topics?: Array<{ id: string; displayName: string }>;
  affiliations?: Array<{ institution: string; country?: string; years?: number[] }>;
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
  } | null;
  primaryLocation: {
    source?: {
      display_name: string;
    };
    landing_page_url?: string;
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

export interface AuthorPageInitialData {
  author: Author | null;
  works: Work[];
  totalPages: number;
  totalCount: number;
}

export default function AuthorPageClient({ initialData, authorId }: { initialData: AuthorPageInitialData; authorId: string }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [author] = useState<Author | null>(initialData.author);
  const [works, setWorks] = useState<Work[]>(initialData.works);
  const [loading] = useState(false);
  const [worksLoading, setWorksLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);
  const [abstractExpanded, setAbstractExpanded] = useState(false);

  const shortId = authorId?.replace('https://openalex.org/', '') || '';
  const { isAuthenticated } = useAuthStore();
  const browseUrl = `/console/deck?queries=${encodeURIComponent(JSON.stringify([`author:${shortId}`]))}&mode=new`;

  // Top paper (works come sorted by cited_by_count desc from API)
  const topPaper = initialData.works[0] || null;

  // Only fetch works on page change (page 1 data comes from server)
  useEffect(() => {
    if (page === 1) return;

    async function fetchWorks() {
      if (!shortId) return;

      setWorksLoading(true);
      try {
        const response = await fetch(`/api/entities/author/${shortId}/works?page=${page}&per_page=25`);
        if (response.ok) {
          const data = await response.json();
          setWorks(data.works);
          setTotalPages(data.meta.totalPages);
          setTotalCount(data.meta.count);
        }
      } catch (error) {
        console.error('Error fetching works:', error);
      } finally {
        setWorksLoading(false);
      }
    }

    fetchWorks();
  }, [shortId, page]);

  const handleCreateDeck = async () => {
    if (!author) return;
    setIsCreatingDeck(true);
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: author.displayName,
          queries: [`author:${shortId}`],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`author:${shortId}`]))}&mode=new`);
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

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!author) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Author Not Found</h1>
          <p className="text-muted-foreground mb-4">The requested author could not be found.</p>
          <Link href="/console/deck" className="text-primary hover:underline">
            Back to Deck
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {/* Author header */}
        <div className="bg-card border border-border border-l-4 border-l-teal-500 rounded-xl p-6 mb-8">
          {/* Name row with Create Deck button */}
          <div className="flex items-start justify-between gap-4 mb-4">
            <h1 className="text-2xl md:text-3xl font-bold text-foreground">
              {author.displayName}
            </h1>
            {isAuthenticated ? (
              <Button
                size="sm"
                variant="outline"
                onClick={handleCreateDeck}
                disabled={isCreatingDeck}
                className="gap-1.5 h-8 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 flex-shrink-0"
              >
                {isCreatingDeck ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Layers className="h-3.5 w-3.5" />}
                Create Deck
              </Button>
            ) : (
              <Link
                href={browseUrl}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 font-medium flex-shrink-0"
              >
                <Layers className="h-3.5 w-3.5" />
                Create Deck
              </Link>
            )}
          </div>

          {/* Two-column layout: metadata + known for */}
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            {/* Left column: metadata */}
            <div className="space-y-3">
              {/* Institution */}
              {author.lastKnownInstitution && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Building2 className="h-4 w-4 flex-shrink-0" />
                  <span>{author.lastKnownInstitution}</span>
                  {author.lastKnownInstitutionCountry && (
                    <span className="text-xs text-muted-foreground/70">({author.lastKnownInstitutionCountry})</span>
                  )}
                </div>
              )}

              {/* Stats */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <BookOpen className="h-4 w-4" />
                  <span>{author.worksCount?.toLocaleString()} papers</span>
                </div>
                <div className="flex items-center gap-1">
                  <Quote className="h-4 w-4 text-amber-500" />
                  <span>{author.citedByCount?.toLocaleString()} citations</span>
                </div>
                {author.hIndex !== undefined && author.hIndex > 0 && (
                  <div className="flex items-center gap-1">
                    <GraduationCap className="h-4 w-4" />
                    <span>h-index: {author.hIndex}</span>
                  </div>
                )}
                {author.i10Index !== undefined && author.i10Index > 0 && (
                  <div className="flex items-center gap-1">
                    <TrendingUp className="h-4 w-4" />
                    <span>i10-index: {author.i10Index}</span>
                  </div>
                )}
                {author.orcid && (
                  <a
                    href={author.orcid}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    ORCID
                  </a>
                )}
              </div>

              {/* Top topics */}
              {author.topics && author.topics.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {author.topics.map((topic) => (
                    <Link
                      key={topic.id}
                      href={`/topic/${topic.id.replace('https://openalex.org/', '')}`}
                      className="px-2.5 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full border border-primary/20 hover:bg-primary/20 transition-colors"
                    >
                      {topic.displayName}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Right column: Known for (top cited paper) */}
            {topPaper && (
              <div className="lg:border-l lg:pl-6 border-border">
                <h4 className="text-sm font-semibold text-muted-foreground mb-2">Known for</h4>
                <Link
                  href={`/paper/${topPaper.id}`}
                  className="block group"
                >
                  <p
                    className="text-sm font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2"
                    dangerouslySetInnerHTML={{ __html: topPaper.title }}
                  />
                </Link>
                {topPaper.abstract && (
                  <div className="mt-1">
                    <p className={`text-xs text-muted-foreground leading-relaxed ${abstractExpanded ? '' : 'line-clamp-3'}`}>
                      {topPaper.abstract}
                    </p>
                    <button
                      onClick={() => setAbstractExpanded(!abstractExpanded)}
                      className="text-xs text-primary hover:underline mt-1"
                    >
                      {abstractExpanded ? 'Show less' : 'Show more'}
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                  {topPaper.publicationYear && (
                    <span>{topPaper.publicationYear}</span>
                  )}
                  <span className="text-amber-600 dark:text-amber-500 font-medium">
                    {topPaper.citedByCount.toLocaleString()} citations
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Papers list */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold">
            Papers by {author.displayName.split(' ').pop()}
            <span className="text-sm font-normal text-muted-foreground ml-2">
              ({totalCount.toLocaleString()} total)
            </span>
          </h2>

          {worksLoading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : works.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No papers found for this author.
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {works.map((work) => (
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
                              {work.authors.slice(0, 3).map((a, idx) => (
                                <span key={a.id}>
                                  {a.id === shortId ? (
                                    <span className="font-medium text-foreground">{a.name}</span>
                                  ) : (
                                    <Link
                                      href={`/author/${a.id}`}
                                      className="hover:text-primary hover:underline"
                                    >
                                      {a.name}
                                    </Link>
                                  )}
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
                          {work.primaryLocation?.source?.display_name && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[200px]">
                                {work.primaryLocation.source.display_name}
                              </span>
                            </>
                          )}
                        </div>

                        {work.primaryTopic && (
                          <Link
                            href={`/topic/${work.primaryTopic.id.replace('https://openalex.org/', '')}`}
                            className="inline-block mt-2 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded hover:bg-primary/20 transition-colors"
                          >
                            {work.primaryTopic.displayName}
                          </Link>
                        )}

                        {work.abstract && (
                          <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                            {work.abstract}
                          </p>
                        )}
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

      <DeckLimitModal
        open={showDeckLimitModal}
        onClose={() => setShowDeckLimitModal(false)}
      />
    </div>
  );
}
