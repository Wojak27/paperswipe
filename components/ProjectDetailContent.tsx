'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from './ui/button';
import { Loader2, MoreVertical, RotateCw, X, FileText, Info, Download, Notebook } from 'lucide-react';
import ProjectGraphView from './ProjectGraphView';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import PaperPdfViewer from './PaperPdfViewer';
import PaperMetadataView from './PaperMetadataView';
import { useLayoutPreference } from '@/hooks/useLayoutPreference';
import { PDFCacheProvider } from '@/lib/pdfCache';
import PaperList from './PaperList';
import { Paper as PaperListPaper } from './PaperListItem';
import BookmarkDialog from './BookmarkDialog';
import TagSelector from './TagSelector';
import { useToast } from './ui/toast';
import { useQuotaStore } from '@/lib/store';
import SwappableResizableLayout from './SwappableResizableLayout';
import ProjectNotes from './ProjectNotes';

interface Paper {
  id: string;
  title: string;
  abstract: string;
  authors: string[];
  categories: string[];
  published_at: string;
  abs_url: string;
  pdf_url: string;
}

interface ProjectDetailContentProps {
  projectId: string;
  papers: Paper[];
}

export default function ProjectDetailContent({ projectId, papers: initialPapers }: ProjectDetailContentProps) {
  // Transform papers to match PaperListPaper format
  const papersWithSavedAt: PaperListPaper[] = initialPapers.map(p => ({
    ...p,
    saved_at: p.published_at, // Use published_at as fallback for saved_at
    tags: [],
  }));

  const [papers, setPapers] = useState<PaperListPaper[]>(papersWithSavedAt);
  const [selectedPaper, setSelectedPaper] = useState<PaperListPaper | null>(papersWithSavedAt[0] || null);
  const [selectedExternalCitation, setSelectedExternalCitation] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'papers' | 'notes'>('papers');
  const [userTier, setUserTier] = useState<'free' | 'pro' | 'lifetime'>('free');
  const [loadingTier, setLoadingTier] = useState(true);
  const searchParams = useSearchParams();
  const router = useRouter();

  // Initialize showGraph from URL query parameter
  const [showGraph, setShowGraph] = useState(() => searchParams.get('view') === 'graph');
  const [graphFilterMode, setGraphFilterMode] = useState<1 | 2 | 3>(1);
  const [extractingCitations, setExtractingCitations] = useState(false);
  const [exportingCitations, setExportingCitations] = useState<'bibtex' | 'ris' | null>(null);

  // Fetch user subscription tier
  useEffect(() => {
    const fetchUserTier = async () => {
      try {
        const response = await fetch('/api/profile');
        if (response.ok) {
          const data = await response.json();
          setUserTier(data.subscription_tier || 'free');
        }
      } catch (error) {
        console.error('[ProjectDetailContent] Error fetching user tier:', error);
      } finally {
        setLoadingTier(false);
      }
    };

    fetchUserTier();
  }, []);

  // Sync URL when showGraph changes
  useEffect(() => {
    const currentView = searchParams.get('view');
    const shouldBeGraph = showGraph;

    if (shouldBeGraph && currentView !== 'graph') {
      const params = new URLSearchParams(searchParams.toString());
      params.set('view', 'graph');
      router.replace(`?${params.toString()}`, { scroll: false });
    } else if (!shouldBeGraph && currentView === 'graph') {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('view');
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [showGraph, searchParams, router]);

  // Trigger citation extraction on initial load if graph view is requested
  useEffect(() => {
    const initialView = searchParams.get('view');
    if (initialView === 'graph' && !extractingCitations) {
      // Trigger extraction for initial graph view
      const extractCitations = async () => {
        setExtractingCitations(true);
        try {
          await fetch(`/api/projects/${projectId}/extract-citations`, {
            method: 'POST',
          });
        } catch (error) {
          console.error('[Citation Extraction] Error on initial load:', error);
        } finally {
          setExtractingCitations(false);
        }
      };
      extractCitations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  const [showTagSelector, setShowTagSelector] = useState(false);
  const [selectedPaperForTags, setSelectedPaperForTags] = useState<PaperListPaper | null>(null);
  const [deletingPaper, setDeletingPaper] = useState<string | null>(null);
  const [sidePanelView, setSidePanelView] = useState<'info' | 'pdf'>('info');
  const [timeBasedLayout, setTimeBasedLayout] = useState(false);
  const [selectedCitationCount, setSelectedCitationCount] = useState<number | undefined>(undefined);
  const { layout, swapLayout } = useLayoutPreference();
  const { showToast } = useToast();
  const { setQuota } = useQuotaStore();

  // Handle force refresh of citations
  const handleForceRefresh = async () => {
    if (!confirm('Force refresh will clear all citation data and re-extract from scratch. This may take a few minutes. Continue?')) {
      return;
    }

    setExtractingCitations(true);

    try {
      const response = await fetch(`/api/projects/${projectId}/extract-citations/force`, {
        method: 'POST',
      });

      if (response.ok) {
        const data = await response.json();
        console.log(`[Force Refresh] Result:`, data);

        showToast({
          message: `Force refreshed ${data.resetCount} papers: ${data.successCount} successful, ${data.failureCount} failed`,
          type: data.failureCount > 0 ? 'error' : 'success'
        });

        // Refresh the page to show new data
        window.location.reload();
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({
          message: errorData.error || 'Failed to force refresh citations',
          type: 'error'
        });
      }
    } catch (error) {
      console.error('[Force Refresh] Error:', error);
      showToast({
        message: 'Failed to force refresh citations',
        type: 'error'
      });
    } finally {
      setExtractingCitations(false);
    }
  };

  // Handle export of project papers as citations
  const handleExport = async (format: 'bibtex' | 'ris') => {
    if (papers.length === 0) {
      showToast({
        message: 'No papers to export',
        type: 'error'
      });
      return;
    }

    setExportingCitations(format);

    try {
      const response = await fetch(`/api/projects/${projectId}/export?format=${format}`);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Failed to export citations');
      }

      // Get the filename from the Content-Disposition header
      const contentDisposition = response.headers.get('content-disposition');
      let filename = `papers_${new Date().toISOString().split('T')[0]}.${format === 'bibtex' ? 'bib' : 'ris'}`;

      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^"]+)"?/);
        if (match) {
          filename = match[1];
        }
      }

      // Create blob and trigger download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast({
        message: `Exported ${papers.length} papers as ${format.toUpperCase()}`,
        type: 'success'
      });
    } catch (error: any) {
      console.error('[Citation Export] Error:', error);
      showToast({
        message: error.message || 'Failed to export citations',
        type: 'error'
      });
    } finally {
      setExportingCitations(null);
    }
  };

  // Handle graph toggle with automatic citation extraction
  const handleGraphToggle = async () => {
    if (!showGraph) {
      // Switching to graph view - show layout immediately, then extract citations
      setShowGraph(true);
      setExtractingCitations(true);

      try {
        const response = await fetch(`/api/projects/${projectId}/extract-citations`, {
          method: 'POST',
        });

        if (response.ok) {
          const data = await response.json();
          console.log(`[Citation Extraction] Result:`, data);

          if (data.successCount > 0 || data.failureCount > 0) {
            const message = data.failureCount > 0
              ? `Extracted citations: ${data.successCount} successful, ${data.failureCount} failed`
              : `Extracted citations from ${data.successCount} papers`;

            showToast({
              message,
              type: data.failureCount > 0 ? 'error' : 'success'
            });
          }
        } else {
          // If extraction fails, still show the graph with existing data
          console.error('[Citation Extraction] Failed to extract citations');
          showToast({
            message: 'Citation extraction encountered errors. Showing graph with existing data.',
            type: 'error'
          });
        }
      } catch (error) {
        console.error('[Citation Extraction] Error:', error);
        // Continue to show graph even if extraction fails
      } finally {
        setExtractingCitations(false);
      }
    } else {
      // Switching back to list view
      setShowGraph(false);
    }
  };

  // Handler functions for paper actions
  const handleAddToProject = (paper: PaperListPaper) => {
    setSelectedPaper(paper);
    setShowBookmarkDialog(true);
  };

  const handleAddToBookmarks = async (paper: PaperListPaper) => {
    try {
      const response = await fetch('/api/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paper.id,
          action: 'bookmark',
        }),
      });

      if (response.ok) {
        showToast({ message: 'Paper bookmarked', type: 'success' });
      } else {
        showToast({ message: 'Failed to bookmark paper', type: 'error' });
      }
    } catch (error) {
      console.error('Error bookmarking paper:', error);
      showToast({ message: 'Failed to bookmark paper', type: 'error' });
    }
  };

  const handleShare = async (paper: PaperListPaper) => {
    const shareText = `${paper.title}\n\nRead on PaperSwipe:\n${window.location.origin}/paper/${paper.id}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: paper.title,
          text: shareText,
        });
      } catch (error) {
        console.error('Error sharing:', error);
      }
    } else {
      // Fallback: copy to clipboard
      try {
        await navigator.clipboard.writeText(shareText);
        showToast({ message: 'Link copied to clipboard', type: 'success' });
      } catch (error) {
        showToast({ message: 'Failed to copy link', type: 'error' });
      }
    }
  };

  const handleOpenTagSelector = (paper: PaperListPaper) => {
    setSelectedPaperForTags(paper);
    setShowTagSelector(true);
  };

  const handleDelete = async (paper: PaperListPaper) => {
    if (!confirm('Remove this paper from the project? This cannot be undone.')) {
      return;
    }

    setDeletingPaper(paper.id);

    try {
      const response = await fetch(`/api/projects/${projectId}/papers/${paper.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // Remove paper from UI
        setPapers(prev => {
          const updated = prev.filter(p => p.id !== paper.id);
          // Select the first paper if available
          setSelectedPaper(updated[0] || null);
          return updated;
        });

        showToast({ message: 'Paper removed from project', type: 'success' });
      } else {
        showToast({ message: 'Failed to remove paper', type: 'error' });
      }
    } catch (error) {
      console.error('Error removing paper:', error);
      showToast({ message: 'Failed to remove paper', type: 'error' });
    } finally {
      setDeletingPaper(null);
    }
  };

  const handleProjectConfirm = async (targetProjectId: string | null) => {
    if (!selectedPaper || !targetProjectId) return;

    try {
      const response = await fetch(`/api/projects/${targetProjectId}/papers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: selectedPaper.id,
          paper: selectedPaper
        }),
      });

      if (response.ok) {
        showToast({ message: 'Paper added to project', type: 'success' });
      } else {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        showToast({ message: errorData.error || 'Failed to add to project', type: 'error' });
      }
    } catch (error) {
      console.error('Error adding paper to project:', error);
      showToast({ message: 'Failed to add to project', type: 'error' });
    }
  };


  const handlePaperAdded = (newPaper: any) => {
    // Add the new paper to the list
    const paperWithSavedAt: PaperListPaper = {
      ...newPaper,
      saved_at: newPaper.published_at,
      tags: [],
    };

    setPapers(prev => [...prev, paperWithSavedAt]);
    setSelectedPaper(paperWithSavedAt);
    setSelectedExternalCitation(null);
  };

  const PdfViewerPanel = () => {
    // Show metadata view for external citations
    if (selectedExternalCitation) {
      return (
        <PaperMetadataView
          citationId={selectedExternalCitation}
          projectId={projectId}
          onPaperAdded={handlePaperAdded}
          onClose={() => {
            setSelectedExternalCitation(null);
            // Restore previous paper selection if available
            if (papers.length > 0 && !selectedPaper) {
              setSelectedPaper(papers[0]);
            }
          }}
        />
      );
    }

    // Show empty state
    if (!selectedPaper) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <p className="mb-2">Select a paper to view</p>
            <p className="text-sm">Click on a paper from the list or graph</p>
          </div>
        </div>
      );
    }

    // Show PDF viewer for project papers
    return (
      <PDFCacheProvider>
        <PaperPdfViewer paper={selectedPaper} />
      </PDFCacheProvider>
    );
  };

  // Left panel with integrated controls
  const LeftPanelContent = () => (
    <div className="h-full flex flex-col">
      {/* Tab bar */}
      <div className="flex items-center border-b mb-2">
        <Button
          variant={activeTab === 'papers' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 text-xs gap-1.5 rounded-none border-b-2"
          onClick={() => setActiveTab('papers')}
        >
          Papers ({papers.length})
        </Button>
        <Button
          variant={activeTab === 'notes' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 text-xs gap-1.5 rounded-none border-b-2"
          onClick={() => setActiveTab('notes')}
        >
          <Notebook className="h-3.5 w-3.5" />
          Notes
        </Button>
      </div>

      {/* Render content based on active tab */}
      {activeTab === 'notes' ? (
        <div className="flex-1 overflow-hidden">
          {loadingTier ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ProjectNotes projectId={projectId} userTier={userTier} />
          )}
        </div>
      ) : (
        <>
          {/* Integrated controls bar for papers tab */}
          <div className="flex items-center justify-between mb-3 pb-2 border-b">
            <div className="flex items-center gap-2">
              <Button
                onClick={handleGraphToggle}
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                disabled={extractingCitations}
              >
                {extractingCitations ? 'Loading...' : showGraph ? 'Papers' : 'Graph'}
              </Button>
              <span className="text-xs text-muted-foreground">
                {papers.length} {papers.length === 1 ? 'paper' : 'papers'}
              </span>
            </div>

        {/* Debug menu */}
        {showGraph && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                disabled={extractingCitations}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                Graph Filter
              </div>
              <DropdownMenuItem onClick={() => setGraphFilterMode(1)}>
                <input
                  type="radio"
                  checked={graphFilterMode === 1}
                  onChange={() => {}}
                  className="h-4 w-4 mr-2"
                />
                <div className="flex flex-col">
                  <span>Project Papers Only</span>
                  <span className="text-xs text-muted-foreground">Direct connections only</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setGraphFilterMode(2)}>
                <input
                  type="radio"
                  checked={graphFilterMode === 2}
                  onChange={() => {}}
                  className="h-4 w-4 mr-2"
                />
                <div className="flex flex-col">
                  <span>Connecting References</span>
                  <span className="text-xs text-muted-foreground">References cited by 2+ papers</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setGraphFilterMode(3)}>
                <input
                  type="radio"
                  checked={graphFilterMode === 3}
                  onChange={() => {}}
                  className="h-4 w-4 mr-2"
                />
                <div className="flex flex-col">
                  <span>All References</span>
                  <span className="text-xs text-muted-foreground">Show all cited papers</span>
                </div>
              </DropdownMenuItem>
              <div className="border-t my-1"></div>
              <DropdownMenuItem onClick={handleForceRefresh} disabled={extractingCitations}>
                <RotateCw className="h-4 w-4 mr-2" />
                Force Refresh Citations
              </DropdownMenuItem>
              <div className="border-t my-1"></div>
              <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                Export Papers
              </div>
              <DropdownMenuItem onClick={() => handleExport('bibtex')} disabled={exportingCitations !== null}>
                {exportingCitations === 'bibtex' ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Export as BibTeX
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('ris')} disabled={exportingCitations !== null}>
                {exportingCitations === 'ris' ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                Export as RIS
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-hidden">
        {extractingCitations ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center max-w-md px-6">
              <div className="mb-4 flex justify-center">
                <Loader2 className="h-12 w-12 animate-spin text-primary" />
              </div>
              <h3 className="text-lg font-semibold mb-2">Extracting Citations</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Analyzing your papers to discover referenced works and build the citation network...
              </p>
              <p className="text-xs text-muted-foreground">
                This may take a moment for the first time. Results will be cached for future use.
              </p>
            </div>
          </div>
        ) : showGraph ? (
          <ProjectGraphView
            projectId={projectId}
            papers={papers}
            selectedPaperId={selectedPaper?.id || selectedExternalCitation || null}
            filterMode={graphFilterMode}
            onNodeClick={(nodeId, isExternal) => {
              if (isExternal) {
                // External citation clicked - show metadata view
                setSelectedExternalCitation(nodeId);
                setSelectedPaper(null);
              } else {
                // Project paper clicked - show PDF viewer
                const paper = papers.find(p => p.id === nodeId);
                if (paper) {
                  setSelectedPaper(paper);
                  setSelectedExternalCitation(null);
                }
              }
            }}
          />
        ) : (
          <PaperList
            papers={papers}
            selectedPaperId={selectedPaper?.id || null}
            onSelectPaper={setSelectedPaper}
            onAddToProject={handleAddToProject}
            onAddToBookmarks={handleAddToBookmarks}
            onShare={handleShare}
            onOpenTagSelector={handleOpenTagSelector}
            onDelete={handleDelete}
            deletingPaper={deletingPaper}
          />
        )}
          </div>
        </>
      )}
    </div>
  );

  // Map layout preference to component layout
  const componentLayout: 'list-left' | 'pdf-left' = layout === 'list-left' ? 'list-left' : 'pdf-left';

  // Full-width graph view with side panel
  if (showGraph) {
    return (
      <div className="w-full">
        <div className="flex gap-4" style={{ height: 'calc(100vh - 180px)' }}>
          {/* Graph takes most of the space */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Graph controls bar */}
            <div className="flex items-center justify-between mb-3 pb-2 border-b">
              <div className="flex items-center gap-2">
                <Button
                  onClick={handleGraphToggle}
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={extractingCitations}
                >
                  Papers
                </Button>
                <span className="text-xs text-muted-foreground">
                  {papers.length} {papers.length === 1 ? 'paper' : 'papers'}
                </span>
              </div>

              {/* Graph filter menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={extractingCitations}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                    Graph Filter
                  </div>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(1)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 1}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>Project Papers Only</span>
                      <span className="text-xs text-muted-foreground">Direct connections only</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(2)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 2}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>Connecting References</span>
                      <span className="text-xs text-muted-foreground">References cited by 2+ papers</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setGraphFilterMode(3)}>
                    <input
                      type="radio"
                      checked={graphFilterMode === 3}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>All References</span>
                      <span className="text-xs text-muted-foreground">Show all cited papers</span>
                    </div>
                  </DropdownMenuItem>
                  <div className="border-t my-1"></div>
                  <DropdownMenuItem onClick={() => setTimeBasedLayout(!timeBasedLayout)}>
                    <input
                      type="checkbox"
                      checked={timeBasedLayout}
                      onChange={() => {}}
                      className="h-4 w-4 mr-2"
                    />
                    <div className="flex flex-col">
                      <span>Time-based Layout</span>
                      <span className="text-xs text-muted-foreground">Order by publication date (X-axis)</span>
                    </div>
                  </DropdownMenuItem>
                  <div className="border-t my-1"></div>
                  <DropdownMenuItem onClick={handleForceRefresh} disabled={extractingCitations}>
                    <RotateCw className="h-4 w-4 mr-2" />
                    Force Refresh Citations
                  </DropdownMenuItem>
                  <div className="border-t my-1"></div>
                  <div className="px-2 py-2 text-xs font-semibold text-muted-foreground">
                    Export Papers
                  </div>
                  <DropdownMenuItem onClick={() => handleExport('bibtex')} disabled={exportingCitations !== null}>
                    {exportingCitations === 'bibtex' ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 mr-2" />
                    )}
                    Export as BibTeX
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleExport('ris')} disabled={exportingCitations !== null}>
                    {exportingCitations === 'ris' ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 mr-2" />
                    )}
                    Export as RIS
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {/* Graph area - full width */}
            <div className="flex-1 overflow-hidden">
              {extractingCitations ? (
                <div className="flex items-center justify-center h-full border border-border rounded-lg bg-secondary/20">
                  <div className="text-center max-w-md px-6">
                    <div className="mb-4 flex justify-center">
                      <Loader2 className="h-12 w-12 animate-spin text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">Extracting Citations</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Analyzing your papers to discover referenced works and build the citation network...
                    </p>
                    <p className="text-xs text-muted-foreground">
                      This may take a moment for the first time. Results will be cached for future use.
                    </p>
                  </div>
                </div>
              ) : (
                <ProjectGraphView
                  projectId={projectId}
                  papers={papers}
                  selectedPaperId={selectedPaper?.id || selectedExternalCitation || null}
                  filterMode={graphFilterMode}
                  timeBasedLayout={timeBasedLayout}
                  onNodeClick={(nodeId, isExternal, nodeData) => {
                    // Store citation count from node data
                    setSelectedCitationCount(nodeData?.citationCount);
                    if (isExternal) {
                      setSelectedExternalCitation(nodeId);
                      setSelectedPaper(null);
                    } else {
                      const paper = papers.find(p => p.id === nodeId);
                      if (paper) {
                        setSelectedPaper(paper);
                        setSelectedExternalCitation(null);
                      }
                    }
                  }}
                />
              )}
            </div>
          </div>

          {/* Side panel for paper details - shows when paper is selected */}
          {(selectedPaper || selectedExternalCitation) && (
            <div className="w-[450px] flex-shrink-0 border border-border rounded-lg overflow-hidden bg-background flex flex-col">
              {/* Panel header with tabs */}
              <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/30">
                <div className="flex items-center gap-1">
                  <Button
                    variant={sidePanelView === 'info' ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-7 text-xs gap-1.5"
                    onClick={() => setSidePanelView('info')}
                  >
                    <Info className="h-3.5 w-3.5" />
                    Info
                  </Button>
                  {selectedPaper && (
                    <Button
                      variant={sidePanelView === 'pdf' ? 'secondary' : 'ghost'}
                      size="sm"
                      className="h-7 text-xs gap-1.5"
                      onClick={() => setSidePanelView('pdf')}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      PDF
                    </Button>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 flex-shrink-0"
                  onClick={() => {
                    setSelectedPaper(null);
                    setSelectedExternalCitation(null);
                    setSidePanelView('info');
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Panel content */}
              <div className="flex-1 overflow-hidden">
                {sidePanelView === 'info' ? (
                  // Info view - show metadata
                  selectedExternalCitation ? (
                    <PaperMetadataView
                      citationId={selectedExternalCitation}
                      projectId={projectId}
                      onPaperAdded={handlePaperAdded}
                      onClose={() => {
                        setSelectedExternalCitation(null);
                        setSidePanelView('info');
                      }}
                    />
                  ) : selectedPaper ? (
                    <div className="h-full overflow-y-auto p-4">
                      {/* Header with title and arXiv link */}
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <h2 className="text-lg font-semibold leading-tight flex-1">{selectedPaper.title}</h2>
                        <a
                          href={`https://arxiv.org/abs/${selectedPaper.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 px-2.5 py-1 text-xs font-medium bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                        >
                          View on arXiv
                        </a>
                      </div>

                      <div className="space-y-4 text-sm">
                        {/* Authors */}
                        <div>
                          <h4 className="font-medium text-muted-foreground mb-1">Authors</h4>
                          <p className="text-foreground">{selectedPaper.authors?.join(', ') || 'Unknown'}</p>
                        </div>

                        {/* Categories */}
                        {selectedPaper.categories && selectedPaper.categories.length > 0 && (
                          <div>
                            <h4 className="font-medium text-muted-foreground mb-1">Categories</h4>
                            <div className="flex flex-wrap gap-1">
                              {selectedPaper.categories.map((cat, i) => (
                                <span key={i} className="px-2 py-0.5 bg-secondary text-secondary-foreground rounded text-xs">
                                  {cat}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Published date and Citations */}
                        <div className="flex gap-6">
                          <div>
                            <h4 className="font-medium text-muted-foreground mb-1">Published</h4>
                            <p className="text-foreground">
                              {selectedPaper.published_at
                                ? new Date(selectedPaper.published_at).toLocaleDateString('en-US', {
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric'
                                  })
                                : 'Unknown'}
                            </p>
                          </div>
                          {selectedCitationCount !== undefined && (
                            <div>
                              <h4 className="font-medium text-muted-foreground mb-1">Citations</h4>
                              <p className="text-foreground font-semibold">
                                {selectedCitationCount} {selectedCitationCount === 1 ? 'paper' : 'papers'} cite this
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Abstract */}
                        <div>
                          <h4 className="font-medium text-muted-foreground mb-1">Abstract</h4>
                          <p className="text-foreground text-sm leading-relaxed">{selectedPaper.abstract}</p>
                        </div>
                      </div>
                    </div>
                  ) : null
                ) : (
                  // PDF view
                  <PDFCacheProvider>
                    <PaperPdfViewer paper={selectedPaper!} />
                  </PDFCacheProvider>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Dialogs */}
        <BookmarkDialog
          open={showBookmarkDialog}
          onClose={() => setShowBookmarkDialog(false)}
          onConfirm={handleProjectConfirm}
          paperTitle={selectedPaper?.title || ''}
        />

        <TagSelector
          open={showTagSelector}
          onClose={() => setShowTagSelector(false)}
          paperId={selectedPaperForTags?.id || ''}
          paperTitle={selectedPaperForTags?.title || ''}
          onTagsSaved={(newTags) => {
            if (selectedPaperForTags) {
              setPapers(prev =>
                prev.map(p =>
                  p.id === selectedPaperForTags.id ? { ...p, tags: newTags } : p
                )
              );
            }
          }}
        />
      </div>
    );
  }

  // Standard list view with resizable layout
  return (
    <div className="w-full">
      {/* Unified view using reusable layout component */}
      <SwappableResizableLayout
        variant="fixed-height"
        height="calc(100vh-180px)"
        layout={componentLayout}
        onLayoutSwap={swapLayout}
        leftContent={<LeftPanelContent />}
        rightContent={<PdfViewerPanel />}
        showMobileSheet={showMobilePaperList}
        onMobileSheetChange={setShowMobilePaperList}
        mobileSheetContent={
          <PaperList
            papers={papers}
            selectedPaperId={selectedPaper?.id || null}
            onSelectPaper={(paper) => {
              setSelectedPaper(paper);
              setShowMobilePaperList(false);
            }}
            onAddToProject={handleAddToProject}
            onAddToBookmarks={handleAddToBookmarks}
            onShare={handleShare}
            onOpenTagSelector={handleOpenTagSelector}
            onDelete={handleDelete}
            deletingPaper={deletingPaper}
          />
        }
        mobileButtonLabel="Papers"
        mobileButtonCount={papers.length}
      />

      {/* Dialogs */}
      <BookmarkDialog
        open={showBookmarkDialog}
        onClose={() => setShowBookmarkDialog(false)}
        onConfirm={handleProjectConfirm}
        paperTitle={selectedPaper?.title || ''}
      />

      <TagSelector
        open={showTagSelector}
        onClose={() => setShowTagSelector(false)}
        paperId={selectedPaperForTags?.id || ''}
        paperTitle={selectedPaperForTags?.title || ''}
        onTagsSaved={(newTags) => {
          if (selectedPaperForTags) {
            setPapers(prev =>
              prev.map(p =>
                p.id === selectedPaperForTags.id ? { ...p, tags: newTags } : p
              )
            );
          }
        }}
      />
    </div>
  );
}
