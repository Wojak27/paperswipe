import Link from "next/link";
import {
  BookOpen,
  Quote,
  Calendar,
  ExternalLink,
  Lock,
  Unlock,
} from "lucide-react";

interface EntityCardProps {
  id: string;
  title: string;
  href: string;
  abstract?: string;
  authors?: string[];
  year?: number | string;
  venue?: string;
  citationCount?: number;
  isOpenAccess?: boolean;
  showActions?: boolean;
  onAddToHot?: () => void;
  onAddToProject?: () => void;
  className?: string;
}

/**
 * Consistent card component for displaying papers across all pages
 * Used in author pages, source pages, topic pages, and related papers sections
 */
export default function EntityCard({
  id,
  title,
  href,
  abstract,
  authors,
  year,
  venue,
  citationCount,
  isOpenAccess,
  className = "",
}: EntityCardProps) {
  // Truncate abstract for preview
  const displayAbstract = abstract
    ? abstract.length > 200
      ? abstract.slice(0, 197) + "..."
      : abstract
    : null;

  return (
    <article
      className={`group relative bg-card border border-border rounded-xl p-5 hover:shadow-lg hover:border-primary/20 transition-all duration-300 ${className}`}
    >
      {/* Open Access Badge */}
      {isOpenAccess !== undefined && (
        <div className="absolute top-4 right-4">
          {isOpenAccess ? (
            <span className="inline-flex items-center gap-1 text-xs text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded-full">
              <Unlock className="w-3 h-3" />
              Open Access
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-2 py-1 rounded-full">
              <Lock className="w-3 h-3" />
              Closed
            </span>
          )}
        </div>
      )}

      {/* Title */}
      <h3 className="text-lg font-semibold leading-tight mb-3 pr-24">
        <Link href={href} className="hover:text-primary transition-colors">
          {title}
        </Link>
      </h3>

      {/* Meta info */}
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mb-3">
        {authors && authors.length > 0 && (
          <span className="flex items-center gap-1">
            <BookOpen className="w-4 h-4" />
            {authors.slice(0, 3).join(", ")}
            {authors.length > 3 && ` +${authors.length - 3} more`}
          </span>
        )}
        {year && (
          <span className="flex items-center gap-1">
            <Calendar className="w-4 h-4" />
            {year}
          </span>
        )}
        {citationCount !== undefined && (
          <span className="flex items-center gap-1">
            <Quote className="w-4 h-4" />
            {citationCount.toLocaleString()} citations
          </span>
        )}
      </div>

      {/* Venue */}
      {venue && (
        <p className="text-sm text-primary font-medium mb-3">{venue}</p>
      )}

      {/* Abstract */}
      {displayAbstract && (
        <p className="text-sm text-muted-foreground line-clamp-3 mb-4">
          {displayAbstract}
        </p>
      )}

      {/* Action link */}
      <Link
        href={href}
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
      >
        View Paper
        <ExternalLink className="w-3 h-3" />
      </Link>
    </article>
  );
}
