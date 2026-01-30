'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Quote, Building2, ExternalLink, Unlock, Lock, Layers, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DeckLimitModal from '@/components/DeckLimitModal';
import { useToast } from '@/components/ui/toast';

interface Author {
  id: string;
  displayName: string;
  worksCount: number;
  citedByCount: number;
  lastKnownInstitution?: string;
  orcid?: string;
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
  }>;
  primaryTopic: {
    id: string;
    displayName: string;
  } | null;
}

export default function AuthorPage() {
  const params = useParams();
  const router = useRouter();
  const authorId = params.id as string;
  const { showToast } = useToast();

  const [author, setAuthor] = useState<Author | null>(null);
  const [works, setWorks] = useState<Work[]>([]);
  const [loading, setLoading] = useState(true);
  const [worksLoading, setWorksLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [showDeckLimitModal, setShowDeckLimitModal] = useState(false);
  const [isCreatingDeck, setIsCreatingDeck] = useState(false);

  // Extract short ID from full OpenAlex URL if needed
  const shortId = authorId?.replace('https://openalex.org/', '') || '';

  useEffect(() => {
    async function fetchAuthor() {
      if (!shortId) return;

      try {
        const response = await fetch(`/api/entities/author/${shortId}`);
        if (response.ok) {
          const data = await response.json();
          setAuthor(data);
        }
      } catch (error) {
        console.error('Error fetching author:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchAuthor();
  }, [shortId]);

  useEffect(() => {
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
        router.push(`/deck?tab=${deck.id}&queries=${encodeURIComponent(JSON.stringify([`author:${shortId}`]))}&mode=new`);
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
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!author) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Author Not Found</h1>
          <p className="text-muted-foreground mb-4">The requested author could not be found.</p>
          <Link href="/deck" className="text-primary hover:underline">
            Back to Deck
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {/* Back link */}
        <Link
          href="/deck"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Deck
        </Link>

        {/* Author header */}
        <div className="bg-card border border-border rounded-xl p-6 mb-8">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
                {author.displayName}
              </h1>
              {author.lastKnownInstitution && (
                <div className="flex items-center gap-2 text-muted-foreground mb-3">
                  <Building2 className="h-4 w-4" />
                  <span>{author.lastKnownInstitution}</span>
                </div>
              )}
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <BookOpen className="h-4 w-4" />
                  <span>{author.worksCount?.toLocaleString()} papers</span>
                </div>
                <div className="flex items-center gap-1">
                  <Quote className="h-4 w-4 text-amber-500" />
                  <span>{author.citedByCount?.toLocaleString()} citations</span>
                </div>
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

        {/* Papers list */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">
              Papers by {author.displayName.split(' ').pop()}
              <span className="text-sm font-normal text-muted-foreground ml-2">
                ({totalCount.toLocaleString()} total)
              </span>
            </h2>
            {author.worksCount > 20 && (
              <Button
                size="sm"
                onClick={handleCreateDeck}
                disabled={isCreatingDeck}
                className="gap-2 bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white"
              >
                {isCreatingDeck ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
                Create a Deck
              </Button>
            )}
          </div>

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
                        >
                          {work.title}
                        </Link>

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
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground disabled:opacity-50 disabled:cursor-not-allowed hover:bg-secondary/80 transition-colors"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground disabled:opacity-50 disabled:cursor-not-allowed hover:bg-secondary/80 transition-colors"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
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
