'use client';

import { useState, useEffect, useCallback } from 'react';
import { ChevronDown, ChevronUp, Loader2, Plus, ExternalLink, BookOpen, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

interface ReferenceWork {
  id: string;
  title: string;
  authors?: string;
  publication_year?: number;
  cited_by_count?: number;
  doi?: string;
}

interface PaperReferencesSectionProps {
  referencedWorks?: string[];  // OpenAlex IDs of papers this paper cites
  relatedWorks?: string[];     // OpenAlex IDs of related papers
  projectId?: string;          // For "Add to Project" action
  onPaperClick?: (openalexId: string) => void;  // When user clicks a reference
  onAddToProject?: (paper: ReferenceWork) => void;  // Add paper to project
  compact?: boolean;           // Compact mode for side panels
}

const INITIAL_LOAD = 5;
const LOAD_MORE_COUNT = 10;

export default function PaperReferencesSection({
  referencedWorks = [],
  relatedWorks = [],
  projectId,
  onPaperClick,
  onAddToProject,
  compact = false,
}: PaperReferencesSectionProps) {
  // State for references (papers this paper cites)
  const [references, setReferences] = useState<ReferenceWork[]>([]);
  const [loadingReferences, setLoadingReferences] = useState(false);
  const [referencesExpanded, setReferencesExpanded] = useState(true);
  const [referencesLoaded, setReferencesLoaded] = useState(0);

  // State for related works
  const [related, setRelated] = useState<ReferenceWork[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [relatedExpanded, setRelatedExpanded] = useState(false);
  const [relatedLoaded, setRelatedLoaded] = useState(0);

  // State for adding to project
  const [addingPaper, setAddingPaper] = useState<string | null>(null);

  const { showToast } = useToast();

  // Fetch batch of works from OpenAlex
  const fetchWorks = useCallback(async (ids: string[], offset: number, count: number): Promise<ReferenceWork[]> => {
    if (ids.length === 0) return [];

    const idsToFetch = ids.slice(offset, offset + count);
    if (idsToFetch.length === 0) return [];

    try {
      const response = await fetch('/api/works/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: idsToFetch }),
      });

      if (!response.ok) {
        console.error('Failed to fetch works batch');
        return [];
      }

      const data = await response.json();
      return data.works || [];
    } catch (error) {
      console.error('Error fetching works:', error);
      return [];
    }
  }, []);

  // Load initial references
  useEffect(() => {
    if (referencedWorks.length > 0 && references.length === 0 && referencesExpanded) {
      setLoadingReferences(true);
      fetchWorks(referencedWorks, 0, INITIAL_LOAD).then(works => {
        setReferences(works);
        setReferencesLoaded(INITIAL_LOAD);
        setLoadingReferences(false);
      });
    }
  }, [referencedWorks, references.length, referencesExpanded, fetchWorks]);

  // Load more references
  const loadMoreReferences = async () => {
    setLoadingReferences(true);
    const works = await fetchWorks(referencedWorks, referencesLoaded, LOAD_MORE_COUNT);
    setReferences(prev => [...prev, ...works]);
    setReferencesLoaded(prev => prev + LOAD_MORE_COUNT);
    setLoadingReferences(false);
  };

  // Load initial related works when expanded
  useEffect(() => {
    if (relatedWorks.length > 0 && related.length === 0 && relatedExpanded) {
      setLoadingRelated(true);
      fetchWorks(relatedWorks, 0, INITIAL_LOAD).then(works => {
        setRelated(works);
        setRelatedLoaded(INITIAL_LOAD);
        setLoadingRelated(false);
      });
    }
  }, [relatedWorks, related.length, relatedExpanded, fetchWorks]);

  // Load more related works
  const loadMoreRelated = async () => {
    setLoadingRelated(true);
    const works = await fetchWorks(relatedWorks, relatedLoaded, LOAD_MORE_COUNT);
    setRelated(prev => [...prev, ...works]);
    setRelatedLoaded(prev => prev + LOAD_MORE_COUNT);
    setLoadingRelated(false);
  };

  // Handle adding paper to project
  const handleAddToProject = async (paper: ReferenceWork) => {
    if (!projectId) return;

    setAddingPaper(paper.id);
    try {
      const response = await fetch(`/api/projects/${projectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          paper: paper,
        }),
      });

      if (response.ok) {
        showToast({ message: 'Paper added to collection', type: 'success' });
        if (onAddToProject) {
          onAddToProject(paper);
        }
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({ message: errorData.error || 'Failed to add paper', type: 'error' });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add paper', type: 'error' });
    } finally {
      setAddingPaper(null);
    }
  };

  // Render a single reference item
  const ReferenceItem = ({ work, showActions = true }: { work: ReferenceWork; showActions?: boolean }) => {
    const shortId = work.id.replace('https://openalex.org/', '');

    return (
      <div
        className={`group p-2 rounded-md hover:bg-muted/50 transition-colors ${
          onPaperClick ? 'cursor-pointer' : ''
        }`}
        onClick={() => onPaperClick?.(work.id)}
      >
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className={`font-medium text-foreground line-clamp-2 ${compact ? 'text-xs' : 'text-sm'}`}>
              {work.title || 'Unknown title'}
            </p>
            <div className={`flex items-center gap-2 mt-1 text-muted-foreground ${compact ? 'text-[10px]' : 'text-xs'}`}>
              {work.authors && (
                <span className="truncate max-w-[150px]">{work.authors}</span>
              )}
              {work.publication_year && (
                <span className="flex-shrink-0">{work.publication_year}</span>
              )}
              {work.cited_by_count !== undefined && work.cited_by_count > 0 && (
                <span className="flex-shrink-0 text-primary">
                  {work.cited_by_count} citations
                </span>
              )}
            </div>
          </div>

          {showActions && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
              {projectId && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToProject(work);
                  }}
                  disabled={addingPaper === work.id}
                  title="Add to collection"
                >
                  {addingPaper === work.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                </Button>
              )}
              {work.doi && (
                <a
                  href={`https://doi.org/${work.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 hover:bg-muted rounded"
                  onClick={(e) => e.stopPropagation()}
                  title="Open DOI"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // If no references or related works, don't render anything
  if (referencedWorks.length === 0 && relatedWorks.length === 0) {
    return null;
  }

  return (
    <div className={`space-y-4 ${compact ? 'text-sm' : ''}`}>
      {/* References Section */}
      {referencedWorks.length > 0 && (
        <div className="border-t border-border pt-4">
          <button
            onClick={() => setReferencesExpanded(!referencesExpanded)}
            className="flex items-center justify-between w-full text-left"
          >
            <div className="flex items-center gap-2">
              <BookOpen className={`text-muted-foreground ${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} />
              <span className={`font-semibold text-foreground ${compact ? 'text-xs' : 'text-sm'}`}>
                References
              </span>
              <span className={`text-muted-foreground ${compact ? 'text-[10px]' : 'text-xs'}`}>
                ({referencedWorks.length})
              </span>
            </div>
            {referencesExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {referencesExpanded && (
            <div className="mt-2 space-y-1">
              {loadingReferences && references.length === 0 ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  {references.map((work) => (
                    <ReferenceItem key={work.id} work={work} />
                  ))}

                  {referencesLoaded < referencedWorks.length && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={loadMoreReferences}
                      disabled={loadingReferences}
                    >
                      {loadingReferences ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        `Load more (${referencedWorks.length - referencesLoaded} remaining)`
                      )}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Related Works Section */}
      {relatedWorks.length > 0 && (
        <div className="border-t border-border pt-4">
          <button
            onClick={() => setRelatedExpanded(!relatedExpanded)}
            className="flex items-center justify-between w-full text-left"
          >
            <div className="flex items-center gap-2">
              <Link2 className={`text-muted-foreground ${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} />
              <span className={`font-semibold text-foreground ${compact ? 'text-xs' : 'text-sm'}`}>
                Related Works
              </span>
              <span className={`text-muted-foreground ${compact ? 'text-[10px]' : 'text-xs'}`}>
                ({relatedWorks.length})
              </span>
            </div>
            {relatedExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {relatedExpanded && (
            <div className="mt-2 space-y-1">
              {loadingRelated && related.length === 0 ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <>
                  {related.map((work) => (
                    <ReferenceItem key={work.id} work={work} />
                  ))}

                  {relatedLoaded < relatedWorks.length && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={loadMoreRelated}
                      disabled={loadingRelated}
                    >
                      {loadingRelated ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Loading...
                        </>
                      ) : (
                        `Load more (${relatedWorks.length - relatedLoaded} remaining)`
                      )}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
