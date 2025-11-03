'use client';

import { useState } from 'react';
import { ExternalLink, List, Network } from 'lucide-react';
import { Button } from './ui/button';
import ProjectGraphView from './ProjectGraphView';

interface Paper {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  abs_url: string;
}

interface ProjectDetailContentProps {
  projectId: string;
  papers: Paper[];
}

export default function ProjectDetailContent({ projectId, papers }: ProjectDetailContentProps) {
  const [viewMode, setViewMode] = useState<'list' | 'graph'>('list');

  return (
    <>
      {/* View Toggle */}
      <div className="mb-6 flex gap-2">
        <Button
          variant={viewMode === 'list' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setViewMode('list')}
          className="gap-2"
        >
          <List className="w-4 h-4" />
          List View
        </Button>
        <Button
          variant={viewMode === 'graph' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setViewMode('graph')}
          className="gap-2"
        >
          <Network className="w-4 h-4" />
          Graph View
        </Button>
      </div>

      {/* Content */}
      {viewMode === 'graph' ? (
        <ProjectGraphView projectId={projectId} />
      ) : papers.length === 0 ? (
        <div className="text-center py-12 bg-muted/50 rounded-lg">
          <p className="text-muted-foreground mb-4">
            No papers in this project yet
          </p>
          <p className="text-sm text-muted-foreground">
            Bookmark papers while swiping to add them to this project
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {papers.map((paper) => (
            <div
              key={paper.id}
              className="p-6 bg-card border border-border rounded-lg hover:border-primary transition-colors"
            >
              {/* Title */}
              <div className="flex items-start justify-between gap-4 mb-3">
                <h2 className="text-lg font-semibold flex-1">
                  {paper.title}
                </h2>
                <a
                  href={paper.abs_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:text-primary/80 flex-shrink-0"
                  title="View on arXiv"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              </div>

              {/* Authors */}
              <p className="text-sm text-muted-foreground mb-3">
                {paper.authors.slice(0, 3).join(', ')}
                {paper.authors.length > 3 && ` +${paper.authors.length - 3} more`}
              </p>

              {/* Abstract (truncated) */}
              <p className="text-sm text-foreground/80 line-clamp-3 mb-3">
                {paper.abstract}
              </p>

              {/* Categories */}
              <div className="flex flex-wrap gap-2">
                {paper.categories.slice(0, 4).map((cat) => (
                  <span
                    key={cat}
                    className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
                  >
                    {cat}
                  </span>
                ))}
                {paper.categories.length > 4 && (
                  <span className="px-2 py-1 text-xs text-muted-foreground">
                    +{paper.categories.length - 4} more
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
