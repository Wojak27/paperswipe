'use client';

import { useState } from 'react';
import { DBPaper } from '@/lib/papers';
import { timeAgo } from '@/lib/time';
import { Calendar, FileText, Users, ExternalLink, Quote } from 'lucide-react';

interface PaperPreviewCardProps {
  paper: DBPaper;
}

export default function PaperPreviewCard({ paper }: PaperPreviewCardProps) {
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

  return (
    <div className="border border-border rounded-lg overflow-hidden bg-gradient-to-br from-background to-muted/20 shadow-sm hover:shadow-md transition-shadow">
      {/* Header with gradient */}
      <div className="bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-blue-500/10 border-b border-border p-6">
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

        {/* Abstract */}
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-2">
            Abstract
          </h4>
          <p className="text-sm text-foreground/80 leading-relaxed">
            {paper.abstract}
          </p>
        </div>

        {/* Authors */}
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Authors
          </h4>
          <p className="text-sm text-foreground/80">
            {showAllAuthors || authorNames.length <= 3 ? (
              <>
                {authorNames.join(', ')}
                {authorNames.length > 3 && (
                  <button
                    onClick={() => setShowAllAuthors(false)}
                    className="text-primary hover:underline ml-1"
                  >
                    (show less)
                  </button>
                )}
              </>
            ) : (
              <>
                {authorNames.slice(0, 3).join(', ')} et al.{' '}
                <button
                  onClick={() => setShowAllAuthors(true)}
                  className="text-primary hover:underline"
                >
                  (+{authorNames.length - 3} more)
                </button>
              </>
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
