'use client';

import { useState } from 'react';
import { X, Users, Calendar, FileText, ExternalLink, BookOpen, Notebook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { DBPaper } from '@/lib/papers';
import PaperReferencesSection from './PaperReferencesSection';
import PaperNotes from './PaperNotes';

interface MetadataDrawerProps {
  paper: DBPaper | null;
  open: boolean;
  onClose: () => void;
  projectId?: string;
  onPaperClick?: (openalexId: string) => void;
  onAddToProject?: (paper: any) => void;
}

export default function MetadataDrawer({
  paper,
  open,
  onClose,
  projectId,
  onPaperClick,
  onAddToProject,
}: MetadataDrawerProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'notes'>('info');

  if (!paper) return null;

  // Get work ID for notes
  const workId = paper.id?.replace(/^https:\/\/openalex\.org\//, '') || '';

  const formatDate = (dateString?: string) => {
    if (!dateString) return null;
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return null;
    }
  };

  // Get OpenAlex URL
  const openalexUrl = paper.id?.startsWith('https://')
    ? paper.id
    : `https://openalex.org/${paper.id}`;

  // Get DOI URL
  const doiUrl = paper.doi
    ? paper.doi.startsWith('https://')
      ? paper.doi
      : `https://doi.org/${paper.doi}`
    : null;

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        side="right"
        className="w-[450px] max-w-[90vw] bg-background border-l border-border p-0 flex flex-col"
      >
        {/* Header with tabs */}
        <div className="flex items-center justify-between px-4 py-2 border-b bg-muted/30">
          <div className="flex items-center gap-1">
            <Button
              variant={activeTab === 'info' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => setActiveTab('info')}
            >
              <FileText className="h-3.5 w-3.5" />
              Info
            </Button>
            {projectId && (
              <Button
                variant={activeTab === 'notes' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() => setActiveTab('notes')}
              >
                <Notebook className="h-3.5 w-3.5" />
                Notes
              </Button>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Content - Info Tab */}
        {activeTab === 'info' && (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {/* Title */}
            <div>
              <h2 className="text-lg font-bold text-foreground leading-tight">
                {paper.title}
              </h2>
            </div>

            {/* Authors */}
            {paper.authorships && paper.authorships.length > 0 && (
              <div className="flex items-start gap-2">
                <Users className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="text-sm text-muted-foreground">
                  {paper.authorships
                    .slice(0, 5)
                    .map(a => a.author?.display_name)
                    .filter(Boolean)
                    .join(', ')}
                  {paper.authorships.length > 5 && ` et al.`}
                </div>
              </div>
            )}

            {/* Publication Date & Citations */}
            <div className="flex items-center gap-4 text-sm">
              {paper.publication_date && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{formatDate(paper.publication_date)}</span>
                </div>
              )}
              {paper.cited_by_count !== undefined && paper.cited_by_count > 0 && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>{paper.cited_by_count} citations</span>
                </div>
              )}
            </div>

            {/* Topics */}
            {paper.topics && paper.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {paper.topics.slice(0, 5).map((topic, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center px-2 py-0.5 text-xs bg-secondary text-secondary-foreground rounded"
                  >
                    {topic.display_name}
                  </span>
                ))}
              </div>
            )}

            {/* Abstract */}
            {paper.abstract && (
              <div className="pt-3 border-t border-border">
                <h3 className="font-semibold text-sm text-foreground mb-2">
                  Abstract
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                  {paper.abstract}
                </p>
              </div>
            )}

            {/* External Links */}
            <div className="pt-3 border-t border-border">
              <h3 className="font-semibold text-sm text-foreground mb-2">
                External Links
              </h3>
              <div className="flex flex-wrap gap-2">
                {doiUrl && (
                  <a
                    href={doiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    DOI
                  </a>
                )}
                <a
                  href={openalexUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded hover:bg-accent transition-colors"
                >
                  <ExternalLink className="h-3 w-3" />
                  OpenAlex
                </a>
                {paper.primary_location?.landing_page_url && (
                  <a
                    href={paper.primary_location.landing_page_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded hover:bg-accent transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Publisher
                  </a>
                )}
              </div>
            </div>

            {/* References and Related Works */}
            <PaperReferencesSection
              referencedWorks={paper.referenced_works}
              relatedWorks={paper.related_works}
              projectId={projectId}
              onPaperClick={onPaperClick}
              onAddToProject={onAddToProject}
              compact
            />
          </div>
        </div>
        )}

        {/* Content - Notes Tab */}
        {activeTab === 'notes' && projectId && (
          <div className="flex-1 overflow-hidden">
            <PaperNotes
              projectId={projectId}
              paperId={workId}
              paperTitle={paper.title}
              className="h-full"
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
