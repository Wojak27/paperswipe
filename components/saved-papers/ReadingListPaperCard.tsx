'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, ExternalLink, FileText, Quote, CheckCircle, BookOpen } from 'lucide-react';
import { DBPaper } from '@/lib/papers';

interface ReadingListPaperCardProps {
  paper: DBPaper;
  libraryProjects?: string[];
}

function formatDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateString;
  }
}

export default function ReadingListPaperCard({ paper, libraryProjects }: ReadingListPaperCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [venueExpanded, setVenueExpanded] = useState(false);

  // Handle multiple authorship formats:
  // 1. OpenAlex format: [{author: {display_name: "..."}, raw_author_name: "..."}]
  // 2. Check for raw_author_name as fallback
  const authorNames: string[] = (() => {
    const authorships = paper.authorships;
    if (!authorships || authorships.length === 0) return [];

    return authorships
      .map(a => a?.author?.display_name || a?.raw_author_name)
      .filter(Boolean) as string[];
  })();

  const displayAuthors = expanded ? authorNames : authorNames.slice(0, 3);
  const hasMoreAuthors = !expanded && authorNames.length > 3;

  // Get venue/source from various locations
  const primarySource = paper.primary_location?.source
    || paper.best_oa_location?.source
    || paper.locations?.find(l => l.source?.display_name)?.source
    || null;

  const venue = primarySource?.display_name
    || paper.primary_location?.raw_source_name
    || null;

  const venueType = primarySource?.type || null;
  const publisher = primarySource?.host_organization_name
    || primarySource?.host_organization
    || null;

  // Extract short name from parentheses if present, e.g. "Proceedings of the ... (NeurIPS)" -> "NeurIPS"
  const parenthesisMatch = venue?.match(/\(([^)]+)\)\s*$/);
  const venueShortName = parenthesisMatch ? parenthesisMatch[1] : null;
  const venueFullName = venue || null;
  const venueLabel = venueType === 'conference' ? 'Conference' : venueType === 'journal' ? 'Journal' : 'Published in';

  // Get PDF URL from various locations
  const pdfUrl = paper.primary_location?.pdf_url
    || paper.best_oa_location?.pdf_url
    || paper.locations?.find(l => l.pdf_url)?.pdf_url
    || null;

  // Get landing page URL
  const landingPageUrl = paper.primary_location?.landing_page_url
    || paper.best_oa_location?.landing_page_url
    || paper.doi ? `https://doi.org/${paper.doi}` : null;

  return (
    <div className="relative border border-border rounded-lg p-4 bg-card hover:border-primary/50 transition-colors">
      {/* Library tag */}
      {libraryProjects && libraryProjects.length > 0 && (
        <div className="absolute top-3 right-3 flex flex-col items-end gap-0.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-500/15 text-green-600 dark:text-green-400 text-xs font-medium rounded-full">
            <CheckCircle className="w-3 h-3" />
            In Library
          </span>
          <span className="text-[10px] text-muted-foreground max-w-[140px] truncate text-right">
            {libraryProjects.join(', ')}
          </span>
        </div>
      )}

      {/* Title */}
      <h3 className={`font-semibold text-lg mb-2 leading-tight ${libraryProjects && libraryProjects.length > 0 ? 'pr-28' : ''}`}>
        <Link
          href={`/paper/${paper.id.replace('https://openalex.org/', '')}`}
          className="hover:text-primary transition-colors"
        >
          {paper.title}
        </Link>
      </h3>

      {/* Authors with date and venue */}
      <div className="text-sm text-muted-foreground mb-3">
        <span>
          {displayAuthors.join(', ')}
          {hasMoreAuthors && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(true);
              }}
              className="text-primary hover:underline ml-1"
            >
              +{authorNames.length - 3} more
            </button>
          )}
          {expanded && authorNames.length > 3 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(false);
              }}
              className="text-primary hover:underline ml-1"
            >
              show less
            </button>
          )}
        </span>
        {paper.publication_date && (
          <span className="ml-1">
            {' '}&bull;{' '}
            {formatDate(paper.publication_date)}
          </span>
        )}
      </div>

      {/* Venue tag */}
      {venueFullName && (
        <div className="mb-3">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setVenueExpanded(!venueExpanded);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-secondary/80 text-secondary-foreground text-xs rounded-full hover:bg-secondary transition-colors max-w-full"
          >
            <BookOpen className="w-3 h-3 shrink-0" />
            <span className={venueExpanded ? '' : 'truncate'}>
              {venueExpanded ? venueFullName : (venueShortName || venueFullName)}
            </span>
            {publisher && publisher !== venue && venueExpanded && (
              <span className="text-muted-foreground shrink-0">&bull; {publisher}</span>
            )}
            {venueShortName && !venueExpanded && (
              <ChevronDown className="w-3 h-3 shrink-0 opacity-50" />
            )}
            {venueShortName && venueExpanded && (
              <ChevronUp className="w-3 h-3 shrink-0 opacity-50" />
            )}
          </button>
          {venueType && venueType !== 'repository' && venueType !== 'other' && (
            <span className="ml-1.5 text-[10px] text-muted-foreground uppercase tracking-wider">
              {venueLabel}
            </span>
          )}
        </div>
      )}

      {/* Metadata row */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground mb-3">
        {paper.cited_by_count > 0 && (
          <span className="flex items-center gap-1">
            <Quote className="w-3 h-3" />
            {paper.cited_by_count.toLocaleString()} citation{paper.cited_by_count !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Topics/Categories */}
      {paper.topics && paper.topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {paper.topics.slice(0, expanded ? undefined : 3).map((topic, index) => (
            <span
              key={topic.id || index}
              className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full"
            >
              {topic.display_name}
            </span>
          ))}
          {!expanded && paper.topics.length > 3 && (
            <span className="px-2 py-0.5 text-muted-foreground text-xs">
              +{paper.topics.length - 3} more
            </span>
          )}
        </div>
      )}

      {/* Abstract (collapsible) */}
      {paper.abstract && (
        <div className="mb-3">
          <p className={`text-sm text-foreground/80 ${!expanded ? 'line-clamp-3' : ''}`}>
            {paper.abstract}
          </p>
        </div>
      )}

      {/* Expand/Collapse button */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs text-primary hover:underline flex items-center gap-1 mb-3"
      >
        {expanded ? (
          <>
            <ChevronUp className="w-3 h-3" />
            Show less
          </>
        ) : (
          <>
            <ChevronDown className="w-3 h-3" />
            Show more
          </>
        )}
      </button>

      {/* Links */}
      <div className="flex flex-wrap gap-2">
        {pdfUrl && (
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-full hover:bg-primary/90 transition-colors"
          >
            <FileText className="w-3 h-3" />
            PDF
          </a>
        )}
        {landingPageUrl && (
          <a
            href={landingPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 bg-secondary text-secondary-foreground rounded-full hover:bg-secondary/80 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            View Source
          </a>
        )}
      </div>
    </div>
  );
}
