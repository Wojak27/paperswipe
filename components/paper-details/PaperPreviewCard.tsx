'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DBPaper } from '@/lib/papers';
import { timeAgo } from '@/lib/time';
import { Calendar, FileText, Users, ExternalLink, Quote, Layers, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface ReferenceWork {
  id: string;
  title: string;
  authors?: string;
  publication_year?: number;
  cited_by_count?: number;
  doi?: string;
}

interface PaperPreviewCardProps {
  paper: DBPaper;
  relatedPapers?: ReferenceWork[];
  loadingRelated?: boolean;
  onCreateDeck?: () => void;
  isCreatingDeck?: boolean;
  deckUrl?: string;
}

export default function PaperPreviewCard({
  paper,
  relatedPapers = [],
  loadingRelated = false,
  onCreateDeck,
  isCreatingDeck = false,
  deckUrl,
}: PaperPreviewCardProps) {
  const router = useRouter();
  const [showAllAuthors, setShowAllAuthors] = useState(false);

  const authorNames = paper.authorships.map(a => a.author.display_name);

  // Get the actual original publication date
  // OpenAlex sometimes updates publication_date for revisions, but created_date preserves the original
  const getOriginalDate = () => {
    if (!paper.created_date) return paper.publication_date;
    const pubDate = new Date(paper.publication_date);
    const createdDate = new Date(paper.created_date);
    // Use the earlier date as the original publication
    return pubDate < createdDate ? paper.publication_date : paper.created_date;
  };

  const originalDate = getOriginalDate();

  // Collect all unique PDF URLs from locations
  const pdfLinks = (() => {
    const pdfUrls = new Map<string, { url: string; source: string }>();

    paper.locations?.forEach(loc => {
      if (loc.pdf_url && !pdfUrls.has(loc.pdf_url)) {
        pdfUrls.set(loc.pdf_url, {
          url: loc.pdf_url,
          source: loc.source?.display_name || 'PDF'
        });
      }
    });

    // Also check open_access url
    if (paper.open_access?.oa_url && !pdfUrls.has(paper.open_access.oa_url)) {
      pdfUrls.set(paper.open_access.oa_url, {
        url: paper.open_access.oa_url,
        source: 'Open Access'
      });
    }

    return Array.from(pdfUrls.values());
  })();

  const hasRelatedPapers = relatedPapers.length > 0 || loadingRelated;

  return (
    <div className="border border-border rounded-lg overflow-hidden bg-gradient-to-br from-background to-muted/20 shadow-sm hover:shadow-md transition-shadow">
      {/* Header with gradient */}
      <div className="bg-gradient-to-r from-teal-500/10 via-emerald-500/10 to-cyan-500/10 border-b border-border p-6">
        {/* Metadata and Links row */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          {/* Metadata */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="w-4 h-4" />
              <span>{timeAgo(originalDate)}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Users className="w-4 h-4" />
              <span>{paper.authorships.length} author{paper.authorships.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Quote className="w-4 h-4" />
              <span>{paper.cited_by_count?.toLocaleString() || 0} citation{paper.cited_by_count !== 1 ? 's' : ''}</span>
            </div>
          </div>

          {/* Links - pushed to right */}
          <div className="flex items-center gap-2">
            {/* PDF Links */}
            {pdfLinks.map((pdf, index) => (
              <a
                key={index}
                href={pdf.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full border border-primary/20 hover:bg-primary/20 transition-colors"
              >
                <FileText className="w-3 h-3" />
                {pdf.source}
              </a>
            ))}

            {/* Publication Page */}
            {paper.primary_location?.landing_page_url && (
              <a
                href={paper.primary_location.landing_page_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-secondary text-secondary-foreground text-xs font-medium rounded-full border border-border hover:bg-secondary/80 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                Publication Page
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 space-y-4">
        {/* Categories */}
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-2">
            Categories
          </h4>
          <div className="flex flex-wrap gap-2">
            {paper.topics.map((topic) => (
              <span
                key={topic.id}
                className="px-3 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full border border-primary/20"
              >
                {topic.display_name}
              </span>
            ))}
          </div>
        </div>

        {/* Two-column: Abstract + Related Papers */}
        <div className={`grid gap-6 ${hasRelatedPapers ? 'lg:grid-cols-[1fr_280px]' : 'grid-cols-1'}`}>
          {/* Left: Abstract */}
          <div>
            <h4 className="text-sm font-semibold text-muted-foreground mb-2">
              Abstract
            </h4>
            {paper.abstract ? (
              <p className="text-sm text-foreground/80 leading-relaxed">
                {paper.abstract}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground italic">
                No abstract available for this paper.
              </p>
            )}
          </div>

          {/* Right: Related Papers */}
          {hasRelatedPapers && (
            <div className="lg:border-l lg:pl-6 border-border">
              {/* Header with Create Deck button */}
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-muted-foreground">
                  Related Papers
                </h4>
                {onCreateDeck ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onCreateDeck}
                    disabled={isCreatingDeck}
                    className="gap-1.5 h-7 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 flex-shrink-0"
                  >
                    {isCreatingDeck ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Layers className="h-3 w-3" />
                    )}
                    Create Deck
                  </Button>
                ) : deckUrl ? (
                  <Link
                    href={deckUrl}
                    className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-full bg-gradient-to-r from-slate-800/10 to-slate-700/10 border border-slate-200 dark:border-slate-700 hover:from-slate-800/20 hover:to-slate-700/20 text-slate-700 dark:text-slate-300 font-medium"
                  >
                    <Layers className="h-3 w-3" />
                    Create Deck
                  </Link>
                ) : null}
              </div>

              {/* Scrollable related papers list */}
              <div className="space-y-1 max-h-[400px] overflow-y-auto pr-1">
                {loadingRelated ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  relatedPapers.map((work) => {
                    const shortId = work.id.replace('https://openalex.org/', '');
                    return (
                      <button
                        key={work.id}
                        onClick={() => router.push(`/paper/${shortId}`)}
                        className="group w-full text-left p-2 rounded-lg hover:bg-muted/50 transition-colors"
                      >
                        <p
                          className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors"
                          dangerouslySetInnerHTML={{ __html: work.title || 'Unknown title' }}
                        />
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                          {work.authors && (
                            <span className="truncate max-w-[120px]">{work.authors}</span>
                          )}
                          {work.publication_year && (
                            <span className="flex-shrink-0">{work.publication_year}</span>
                          )}
                          {work.cited_by_count !== undefined && work.cited_by_count > 0 && (
                            <span className="flex-shrink-0 text-primary">
                              {work.cited_by_count} cit.
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Authors */}
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Authors
          </h4>
          <p className="text-sm text-foreground/80">
            {(showAllAuthors ? paper.authorships : paper.authorships.slice(0, 3)).map((authorship, idx, arr) => {
              const authorId = authorship.author.id?.replace('https://openalex.org/', '');
              return (
                <span key={authorship.author.id}>
                  <Link
                    href={`/author/${authorId}`}
                    className="hover:text-primary hover:underline"
                  >
                    {authorship.author.display_name}
                  </Link>
                  {idx < arr.length - 1 ? ', ' : ''}
                </span>
              );
            })}
            {!showAllAuthors && paper.authorships.length > 3 && (
              <>
                {' '}et al.{' '}
                <button
                  onClick={() => setShowAllAuthors(true)}
                  className="text-primary hover:underline"
                >
                  (+{paper.authorships.length - 3} more)
                </button>
              </>
            )}
            {showAllAuthors && paper.authorships.length > 3 && (
              <button
                onClick={() => setShowAllAuthors(false)}
                className="text-primary hover:underline ml-1"
              >
                (show less)
              </button>
            )}
          </p>
        </div>

        <div className="pt-3 border-t border-border">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-muted-foreground">OpenAlex ID: </span>
              <a
                href={paper.id}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-mono text-primary hover:underline"
              >
                {paper.id}
              </a>
            </div>
            <div className="text-xs text-muted-foreground">
              Published {new Date(originalDate).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
