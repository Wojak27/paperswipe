'use client';

import { useState } from 'react';
import { ExternalLink, FlipHorizontal, Menu } from 'lucide-react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import ProjectGraphView from './ProjectGraphView';
import PaperPdfViewer from './PaperPdfViewer';
import { Button } from './ui/button';
import { useLayoutPreference } from '@/hooks/useLayoutPreference';
import { PDFCacheProvider } from '@/lib/pdfCache';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Sheet, SheetContent } from './ui/sheet';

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

export default function ProjectDetailContent({ projectId, papers }: ProjectDetailContentProps) {
  const [selectedPaper, setSelectedPaper] = useState<Paper | null>(papers[0] || null);
  const [showGraph, setShowGraph] = useState(false);
  const [showMobilePaperList, setShowMobilePaperList] = useState(false);
  const { layout, swapLayout } = useLayoutPreference();
  const isMobile = useMediaQuery('(max-width: 768px)');

  const PapersList = () => {
    if (papers.length === 0) {
      return (
        <div className="text-center py-12 bg-muted/50 rounded-lg">
          <p className="text-muted-foreground mb-4">
            No papers in this project yet
          </p>
          <p className="text-sm text-muted-foreground">
            Bookmark papers while swiping to add them to this project
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3 h-full overflow-y-auto pr-2">
        {papers.map((paper) => (
          <div
            key={paper.id}
            onClick={() => {
              setSelectedPaper(paper);
              setShowMobilePaperList(false);
            }}
            className={`p-4 bg-card border rounded-lg cursor-pointer transition-all ${
              selectedPaper?.id === paper.id
                ? 'border-primary bg-primary/5'
                : 'border-border hover:border-primary/50'
            }`}
          >
            {/* Title */}
            <div className="flex items-start justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold flex-1 line-clamp-2">
                {paper.title}
              </h3>
              <a
                href={paper.abs_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-primary hover:text-primary/80 flex-shrink-0"
                title="View on arXiv"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>

            {/* Authors */}
            <p className="text-xs text-muted-foreground mb-2">
              {paper.authors.slice(0, 2).join(', ')}
              {paper.authors.length > 2 && ` +${paper.authors.length - 2}`}
            </p>

            {/* Categories */}
            <div className="flex flex-wrap gap-1.5">
              {paper.categories.slice(0, 3).map((cat) => (
                <span
                  key={cat}
                  className="px-2 py-0.5 bg-secondary text-secondary-foreground text-xs rounded-full"
                >
                  {cat}
                </span>
              ))}
              {paper.categories.length > 3 && (
                <span className="px-2 py-0.5 text-xs text-muted-foreground">
                  +{paper.categories.length - 3}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const PdfViewerPanel = () => {
    if (!selectedPaper) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <p className="mb-2">Select a paper to view</p>
            <p className="text-sm">Click on a paper from the list</p>
          </div>
        </div>
      );
    }

    return (
      <PDFCacheProvider>
        <PaperPdfViewer paper={selectedPaper} />
      </PDFCacheProvider>
    );
  };

  const GraphToggleButton = () => (
    <Button
      onClick={() => setShowGraph(!showGraph)}
      variant="outline"
      size="sm"
      className="mb-4"
    >
      {showGraph ? 'Show Papers' : 'Show Citation Graph'}
    </Button>
  );

  return (
    <div className="w-full">
      {/* Mobile: Full-screen PDF with Sheet for papers list */}
      {isMobile ? (
        <>
          <div className="mb-4">
            <GraphToggleButton />
          </div>

          {showGraph ? (
            <ProjectGraphView projectId={projectId} />
          ) : (
            <>
              {/* PDF Viewer - Full screen */}
              <div className="relative h-[calc(100vh-200px)]">
                {selectedPaper ? (
                  <PDFCacheProvider key={selectedPaper.id}>
                    <PaperPdfViewer key={selectedPaper.id} paper={selectedPaper} />
                  </PDFCacheProvider>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    Select a paper to view PDF
                  </div>
                )}

                {/* Floating "Papers" button */}
                <Button
                  onClick={() => setShowMobilePaperList(true)}
                  className="fixed top-20 left-4 z-40 shadow-lg"
                  size="sm"
                >
                  <Menu className="h-4 w-4 mr-2" />
                  Papers ({papers.length})
                </Button>
              </div>

              {/* Sheet with paper list */}
              <Sheet open={showMobilePaperList} onOpenChange={setShowMobilePaperList}>
                <SheetContent side="left" className="w-[85vw] p-0">
                  <div className="p-4">
                    <PapersList />
                  </div>
                </SheetContent>
              </Sheet>
            </>
          )}
        </>
      ) : (
        // Desktop: Resizable split layout with swap button
        <div className="hidden md:block">
          <div className="mb-4 flex items-center gap-3">
            <GraphToggleButton />
            <span className="text-sm text-muted-foreground">
              {papers.length} {papers.length === 1 ? 'paper' : 'papers'}
            </span>
          </div>

          {showGraph ? (
            <ProjectGraphView projectId={projectId} />
          ) : (
            <PanelGroup direction="horizontal" autoSaveId="project-papers-layout">
              {layout === 'list-left' ? (
                <>
                  {/* Papers list on left */}
                  <Panel defaultSize={35} minSize={25} maxSize={50}>
                    <div className="h-full pr-3">
                      <PapersList />
                    </div>
                  </Panel>

                  {/* Swap button on resize handle */}
                  <PanelResizeHandle className="relative w-1 bg-border hover:bg-primary/50 transition-colors cursor-col-resize group">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                      <Button
                        onClick={swapLayout}
                        size="icon"
                        variant="secondary"
                        className="h-8 w-8 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Swap layout"
                      >
                        <FlipHorizontal className="h-4 w-4" />
                      </Button>
                    </div>
                  </PanelResizeHandle>

                  {/* PDF viewer on right */}
                  <Panel defaultSize={65} minSize={50}>
                    <div className="h-full pl-3 max-h-[calc(100vh-250px)]" key={selectedPaper?.id}>
                      <PdfViewerPanel />
                    </div>
                  </Panel>
                </>
              ) : (
                <>
                  {/* PDF viewer on left */}
                  <Panel defaultSize={65} minSize={50}>
                    <div className="h-full pr-3 max-h-[calc(100vh-250px)]" key={selectedPaper?.id}>
                      <PdfViewerPanel />
                    </div>
                  </Panel>

                  {/* Swap button on resize handle */}
                  <PanelResizeHandle className="relative w-1 bg-border hover:bg-primary/50 transition-colors cursor-col-resize group">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
                      <Button
                        onClick={swapLayout}
                        size="icon"
                        variant="secondary"
                        className="h-8 w-8 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Swap layout"
                      >
                        <FlipHorizontal className="h-4 w-4" />
                      </Button>
                    </div>
                  </PanelResizeHandle>

                  {/* Papers list on right */}
                  <Panel defaultSize={35} minSize={25} maxSize={50}>
                    <div className="h-full pl-3">
                      <PapersList />
                    </div>
                  </Panel>
                </>
              )}
            </PanelGroup>
          )}
        </div>
      )}
    </div>
  );
}
