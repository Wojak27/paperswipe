'use client';

import { ArxivPaper } from '@/lib/papers';
import { timeAgo } from '@/lib/time';
import { Calendar, FileText, Users } from 'lucide-react';

interface PaperPreviewCardProps {
  paper: ArxivPaper;
}

export default function PaperPreviewCard({ paper }: PaperPreviewCardProps) {
  // Format authors display (limit to 3 with et al.)
  const authorsDisplay = paper.authors.length > 3
    ? `${paper.authors.slice(0, 3).join(', ')} et al. (+${paper.authors.length - 3} more)`
    : paper.authors.join(', ');

  return (
    <div className="border border-border rounded-lg overflow-hidden bg-gradient-to-br from-background to-muted/20 shadow-sm hover:shadow-md transition-shadow">
      {/* Header with gradient */}
      <div className="bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-blue-500/10 border-b border-border p-6">
        <h3 className="text-xl font-bold text-foreground mb-3 leading-tight">
          {paper.title}
        </h3>

        {/* Metadata row */}
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4" />
            <span>{timeAgo(paper.published_at)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="w-4 h-4" />
            <span>v{paper.version}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            <span>{paper.authors.length} author{paper.authors.length !== 1 ? 's' : ''}</span>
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
            {paper.categories.map((cat) => (
              <span
                key={cat}
                className="px-3 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full border border-primary/20"
              >
                {cat}
              </span>
            ))}
          </div>
        </div>

        {/* Abstract Preview */}
        <div>
          <h4 className="text-sm font-semibold text-muted-foreground mb-2">
            Abstract
          </h4>
          <p className="text-sm text-foreground/80 leading-relaxed line-clamp-6">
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
            {authorsDisplay}
          </p>
        </div>

        {/* arXiv ID */}
        <div className="pt-3 border-t border-border">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-muted-foreground">arXiv ID: </span>
              <a
                href={paper.abs_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-mono text-primary hover:underline"
              >
                {paper.id}
              </a>
            </div>
            <div className="text-xs text-muted-foreground">
              Published {new Date(paper.published_at).toLocaleDateString('en-US', {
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
