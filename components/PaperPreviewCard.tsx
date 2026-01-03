'use client';

import { DBPaper } from '@/lib/papers';
import { timeAgo } from '@/lib/time';
import { Calendar, FileText, Users } from 'lucide-react';

interface PaperPreviewCardProps {
  paper: DBPaper;
}

export default function PaperPreviewCard({ paper }: PaperPreviewCardProps) {
  // Format authors display (limit to 3 with et al.)
  const authorsDisplay = paper.authorships.length > 3
    ? `${paper.authorships.slice(0, 3).join(', ')} et al. (+${paper.authorships.length - 3} more)`
    : paper.authorships.join(', ');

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
            <span>{timeAgo(paper.publication_date)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            <span>{paper.authorships.length} author{paper.authorships.length !== 1 ? 's' : ''}</span>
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
              Published {new Date(paper.publication_date).toLocaleDateString('en-US', {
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
