'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, Quote, ExternalLink, Unlock, Lock, Layers, Loader2, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DeckLimitModal from '@/components/swipe-deck/DeckLimitModal';
import Pagination from '@/components/shared-ui/Pagination';
import { useToast } from '@/components/ui/toast';
import { useAuthStore } from '@/lib/store';

export interface Topic {
  id: string;
  displayName: string;
  worksCount: number;
  citedByCount: number;
  description?: string;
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

export interface TopicPageInitialData {
  topic: Topic | null;
  works: Work[];
  totalPages: number;
  totalCount: number;
}

export default function TopicPageClient({ initialData, topicId }: { initialData: TopicPageInitialData; topicId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { isAuthenticated } = useAuthStore();

  const [topic] = useState<Topic | null>(initialData.topic);
  const [works, setWorks] = useState<Work[]>(initialData.works);
  const [loading] = useState(false);
  const [worksLoading, setWorksLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initialData.totalPages);
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);

  const shortId = topicId?.replace('https://openalex.org/', '') || '';
  const browseUrl = `/console/deck?queries=${encodeURIComponent(JSON.stringify([`topic:${shortId}`]))}&mode=new`;

  // Only fetch works on page change (page 1 data comes from server)
  useEffect(() => {
    if (page === 1) return;

    async function fetchWorks() {
      if (!shortId) return;

      setWorksLoading(true);
      try {
        const response = await fetch(`/api/entities/topic/${shortId}/works?page=${page}&per_page=25`);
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
    if (!topic) return;
    setIsCreatingDeck(true);
    try {
      const response = await fetch('/api/decks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: topic.displayName,
          queries: [`topic:${shortId}`],
          position: 0,
        }),
      });

      if (response.status === 403) {
        setShowDeckLimitModal(true);
        return;
      }

      if (response.ok) {
        const { deck } = await response.json();
        router.push(`/console/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`topic:${shortId}`]))}&mode=new`);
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

  if (!topic) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Topic Not Found</h1>
          <p className="text-muted-foreground mb-4">The requested topic could not be found.</p>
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
        {/* Topic header */}
        <div className="bg-card border border-border border-l-4 border-l-teal-500 rounded-xl p-6 mb-8">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
                {topic.displayName}
              </h1>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <BookOpen className="h-4 w-4" />
                  <span>{topic.worksCount?.toLocaleString()} papers</span>
                </div>
                <div className="flex items-center gap-1">
                  <Quote className="h-4 w-4 text-amber-500" />
                  <span>{topic.citedByCount?.toLocaleString()} citations</span>
                </div>
              </div>
            </div>
            <a
              href={`https://openalex.org/${shortId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              View on OpenAlex
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Swipe CTA */}
        <div className="bg-gradient-to-r from-slate-800/10 to-slate-700/10 dark:from-slate-700/10 dark:to-slate-600/10 border border-slate-200/50 dark:border-slate-700/30 rounded-xl p-6 mb-8">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Swipe through {topic.displayName} papers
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
              {isAuthenticated && topic.worksCount > 20 && (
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
            Papers in this topic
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
              No papers found in this topic.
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
                          {work.primaryLocation?.source?.display_name && (
                            <>
                              <span>•</span>
                              <span className="truncate max-w-[200px]">
                                {work.primaryLocation.source.display_name}
                              </span>
                            </>
                          )}
                        </div>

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
