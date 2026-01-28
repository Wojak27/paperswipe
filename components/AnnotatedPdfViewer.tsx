'use client';

import { useMemo, useEffect, useCallback, useState } from 'react';
import { createPluginRegistration } from '@embedpdf/core';
import { EmbedPDF } from '@embedpdf/core/react';
import { usePdfiumEngine } from '@embedpdf/engines/react';
import { Viewport, ViewportPluginPackage } from '@embedpdf/plugin-viewport/react';
import { Scroller, ScrollPluginPackage, useScroll, ScrollStrategy } from '@embedpdf/plugin-scroll/react';
import { SpreadPluginPackage, SpreadMode, useSpread } from '@embedpdf/plugin-spread/react';
import { ZoomPluginPackage, useZoom, ZoomMode } from '@embedpdf/plugin-zoom/react';
import {
  DocumentContent,
  DocumentManagerPluginPackage,
} from '@embedpdf/plugin-document-manager/react';
import { RenderLayer, RenderPluginPackage } from '@embedpdf/plugin-render/react';
import { PagePointerProvider, InteractionManagerPluginPackage } from '@embedpdf/plugin-interaction-manager/react';
import { SelectionLayer, SelectionPluginPackage, useSelectionCapability } from '@embedpdf/plugin-selection/react';
import { HistoryPluginPackage } from '@embedpdf/plugin-history/react';
import { AnnotationLayer, useAnnotation, AnnotationPluginPackage } from '@embedpdf/plugin-annotation/react';
import { Highlighter, Pen, Type, Square, Circle, Undo, Redo, Trash2, Loader2, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Columns2, FileText, Copy, GalleryVertical, GalleryHorizontal } from 'lucide-react';
import { usePdfViewerSettingsStore } from '@/lib/pdfViewerSettingsStore';
import { Button } from './ui/button';
import { cn } from '@/lib/utils';

interface AnnotatedPdfViewerProps {
  pdfUrl: string;
  workId: string;
  projectId?: string;
  onAnnotationsChange?: (annotations: unknown[]) => void;
  initialAnnotations?: unknown[];
  className?: string;
}

// Annotation toolbar component
function AnnotationToolbar({
  documentId,
  onViewModeChange,
}: {
  documentId: string;
  onViewModeChange?: () => void;
}) {
  const { provides: annotationApi, state } = useAnnotation(documentId);
  const { provides: zoomApi, state: zoomState } = useZoom(documentId);
  const { provides: spreadApi, spreadMode } = useSpread(documentId);
  const activeTool = state?.activeToolId;

  // Global settings
  const { scrollDirection, setScrollDirection, setZoomLevel } = usePdfViewerSettingsStore();

  const tools = [
    { id: 'highlight', icon: Highlighter, label: 'Highlight' },
    { id: 'ink', icon: Pen, label: 'Draw' },
    { id: 'freeText', icon: Type, label: 'Text Note' },
    { id: 'square', icon: Square, label: 'Rectangle' },
    { id: 'circle', icon: Circle, label: 'Circle' },
  ] as const;

  const setTool = useCallback((toolId: string) => {
    if (annotationApi) {
      if (activeTool === toolId) {
        annotationApi.setActiveTool(null);
      } else {
        annotationApi.setActiveTool(toolId as 'highlight' | 'ink' | 'freeText' | 'square' | 'circle');
      }
    }
  }, [annotationApi, activeTool]);

  const handleZoomIn = useCallback(() => {
    zoomApi?.zoomIn();
  }, [zoomApi]);

  const handleZoomOut = useCallback(() => {
    zoomApi?.zoomOut();
  }, [zoomApi]);

  // Save zoom level when it changes
  useEffect(() => {
    if (zoomState?.currentZoomLevel) {
      setZoomLevel(zoomState.currentZoomLevel);
    }
  }, [zoomState?.currentZoomLevel, setZoomLevel]);

  const handleToggleSpread = useCallback(() => {
    if (spreadApi) {
      const newMode = spreadMode === SpreadMode.None ? SpreadMode.Odd : SpreadMode.None;
      spreadApi.setSpreadMode(newMode);
    }
  }, [spreadApi, spreadMode]);

  const handleToggleScrollDirection = useCallback(() => {
    const newDirection = scrollDirection === 'vertical' ? 'horizontal' : 'vertical';
    setScrollDirection(newDirection);
    onViewModeChange?.();
  }, [scrollDirection, setScrollDirection, onViewModeChange]);

  const handleUndo = useCallback(() => {
    // History plugin handles undo
  }, []);

  const handleRedo = useCallback(() => {
    // History plugin handles redo
  }, []);

  const handleDelete = useCallback(() => {
    if (annotationApi) {
      const selection = annotationApi.getSelectedAnnotation?.();
      if (selection) {
        annotationApi.deleteAnnotation(
          selection.object.pageIndex,
          selection.object.id
        );
      }
    }
  }, [annotationApi]);

  const isTwoPageMode = spreadMode === SpreadMode.Odd || spreadMode === SpreadMode.Even;
  const zoomLevel = zoomState?.currentZoomLevel ?? 1;
  const zoomPercent = Math.round(zoomLevel * 100);

  const isHorizontal = scrollDirection === 'horizontal';
  const ScrollIcon = isHorizontal ? GalleryHorizontal : GalleryVertical;
  const scrollLabel = isHorizontal ? 'H-Scroll' : 'V-Scroll';

  return (
    <div className="flex items-center gap-1 p-2 border-b bg-muted/30 flex-wrap">
      {/* Scroll direction toggle */}
      <Button
        variant="ghost"
        size="sm"
        className="h-8 px-2 gap-1"
        onClick={handleToggleScrollDirection}
        title={`Scroll: ${scrollLabel} (click to toggle)`}
      >
        <ScrollIcon className="h-4 w-4" />
        <span className="text-xs">{scrollLabel}</span>
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      {/* Zoom controls */}
      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={handleZoomOut}
          title="Zoom Out"
        >
          <ZoomOut className="h-4 w-4" />
        </Button>
        <span className="text-xs text-muted-foreground w-10 text-center">{zoomPercent}%</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={handleZoomIn}
          title="Zoom In"
        >
          <ZoomIn className="h-4 w-4" />
        </Button>
      </div>

      <div className="w-px h-6 bg-border mx-1" />

      {/* Page layout toggle */}
      <Button
        variant={isTwoPageMode ? 'secondary' : 'ghost'}
        size="sm"
        className="h-8 px-2 gap-1"
        onClick={handleToggleSpread}
        title={isTwoPageMode ? 'Single Page' : 'Two Page View'}
      >
        {isTwoPageMode ? <FileText className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}
        <span className="text-xs">{isTwoPageMode ? '1-up' : '2-up'}</span>
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      {/* Annotation tools */}
      <div className="flex items-center gap-0.5">
        {tools.map((tool) => (
          <Button
            key={tool.id}
            variant={activeTool === tool.id ? 'secondary' : 'ghost'}
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => setTool(tool.id)}
            title={tool.label}
          >
            <tool.icon className="h-4 w-4" />
          </Button>
        ))}
      </div>

      <div className="w-px h-6 bg-border mx-1" />

      <div className="flex items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={handleUndo}
          title="Undo"
        >
          <Undo className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={handleRedo}
          title="Redo"
        >
          <Redo className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
          onClick={handleDelete}
          title="Delete Selected"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// Annotation event listener component
function AnnotationEventListener({
  documentId,
  onChange,
}: {
  documentId: string;
  onChange: (annotations: unknown[]) => void;
}) {
  const { provides: annotationApi } = useAnnotation(documentId);

  useEffect(() => {
    if (!annotationApi) return;

    const unsubscribe = annotationApi.onAnnotationEvent?.((event: { type: string; committed?: boolean }) => {
      if (event.committed) {
        onChange([]);
      }
    });

    return () => {
      unsubscribe?.();
    };
  }, [annotationApi, onChange]);

  return null;
}

// Selection popup component
interface SelectionPopupProps {
  documentId: string;
  placement: { suggestTop: boolean; spaceAbove?: number; spaceBelow?: number };
  menuWrapperProps: React.HTMLAttributes<HTMLDivElement>;
}

function SelectionPopup({ documentId, placement, menuWrapperProps }: SelectionPopupProps) {
  const { provides: selectionApi } = useSelectionCapability();
  const { provides: annotationApi } = useAnnotation(documentId);

  const handleCopy = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    selectionApi?.copyToClipboard(documentId);
  }, [selectionApi, documentId]);

  const handleHighlight = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!annotationApi || !selectionApi) return;
    annotationApi.setActiveTool('highlight');
    selectionApi.clear(documentId);
  }, [annotationApi, selectionApi, documentId]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return (
    <div
      {...menuWrapperProps}
      className="absolute z-50 flex items-center gap-1 p-1.5 bg-popover border rounded-lg shadow-lg"
      style={{
        ...menuWrapperProps.style,
        transform: placement.suggestTop
          ? 'translate(-50%, -100%) translateY(-8px)'
          : 'translate(-50%, 0) translateY(8px)',
      }}
      onMouseDown={handleMouseDown}
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0 hover:bg-accent"
        onMouseDown={handleCopy}
        title="Copy"
      >
        <Copy className="h-4 w-4" />
      </Button>
      <div className="w-px h-5 bg-border" />
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0 hover:bg-accent"
        onMouseDown={handleHighlight}
        title="Highlight"
      >
        <Highlighter className="h-4 w-4" />
      </Button>
    </div>
  );
}

// Navigation button component
function NavButton({
  direction,
  onClick,
  disabled,
}: {
  direction: 'left' | 'right';
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "absolute top-1/2 -translate-y-1/2 z-10 h-10 w-10 p-0 rounded-full bg-background/80 hover:bg-background shadow-md border",
        direction === 'left' ? 'left-2' : 'right-2'
      )}
      onClick={onClick}
      disabled={disabled}
      title={direction === 'left' ? 'Previous Page' : 'Next Page'}
    >
      {direction === 'left' ? (
        <ChevronLeft className="h-5 w-5" />
      ) : (
        <ChevronRight className="h-5 w-5" />
      )}
    </Button>
  );
}

// Page indicator component
function PageIndicator({
  currentPage,
  totalPages,
}: {
  currentPage: number;
  totalPages: number;
}) {
  return (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1 bg-background/80 rounded-full shadow-md border text-sm text-muted-foreground">
      {currentPage} / {totalPages}
    </div>
  );
}

// PDF Viewer content with navigation
function PdfViewerContent({ documentId }: { documentId: string }) {
  const { provides: scrollApi, state: scrollState } = useScroll(documentId);

  // Get page info directly from scroll plugin state
  const currentPage = (scrollState?.currentPage ?? 0) + 1; // 0-indexed to 1-indexed
  const totalPages = scrollState?.totalPages ?? 1;

  const handlePrevPage = useCallback(() => {
    if (scrollApi && currentPage > 1) {
      scrollApi.scrollToPage?.({ pageNumber: currentPage - 2, behavior: 'smooth' });
    }
  }, [scrollApi, currentPage]);

  const handleNextPage = useCallback(() => {
    if (scrollApi && currentPage < totalPages) {
      scrollApi.scrollToPage?.({ pageNumber: currentPage, behavior: 'smooth' });
    }
  }, [scrollApi, currentPage, totalPages]);

  return (
    <div className="relative flex-1 min-h-0 h-full overflow-hidden">
      {/* Left navigation button */}
      <NavButton
        direction="left"
        onClick={handlePrevPage}
        disabled={currentPage <= 1}
      />

      {/* PDF Viewport */}
      <Viewport
        documentId={documentId}
        style={{ backgroundColor: '#ffffff' }}
        className="h-full w-full pdf-viewport-scroll"
      >
        <Scroller
          documentId={documentId}
          renderPage={({ width, height, pageIndex }) => (
            <PagePointerProvider
              documentId={documentId}
              pageIndex={pageIndex}
            >
              <div
                style={{
                  width,
                  height,
                  position: 'relative',
                  userSelect: 'none',
                }}
                className="pdf-page"
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
              >
                <RenderLayer
                  documentId={documentId}
                  pageIndex={pageIndex}
                />
                <SelectionLayer
                  documentId={documentId}
                  pageIndex={pageIndex}
                  selectionMenu={({ placement, menuWrapperProps }) => (
                    <SelectionPopup
                      documentId={documentId}
                      placement={placement}
                      menuWrapperProps={menuWrapperProps}
                    />
                  )}
                />
                <AnnotationLayer
                  documentId={documentId}
                  pageIndex={pageIndex}
                />
              </div>
            </PagePointerProvider>
          )}
        />
      </Viewport>

      {/* Right navigation button */}
      <NavButton
        direction="right"
        onClick={handleNextPage}
        disabled={currentPage >= totalPages}
      />

      {/* Page indicator */}
      <PageIndicator currentPage={currentPage} totalPages={totalPages} />
    </div>
  );
}

export default function AnnotatedPdfViewer({
  pdfUrl,
  workId,
  projectId,
  onAnnotationsChange,
  initialAnnotations,
  className,
}: AnnotatedPdfViewerProps) {
  const { engine, isLoading: engineLoading } = usePdfiumEngine();
  const { scrollDirection } = usePdfViewerSettingsStore();
  const [key, setKey] = useState(0);

  // Determine scroll strategy based on user settings
  const scrollStrategy = scrollDirection === 'horizontal'
    ? ScrollStrategy.Horizontal
    : ScrollStrategy.Vertical;

  // Create plugins with proper configuration
  const plugins = useMemo(() => [
    createPluginRegistration(DocumentManagerPluginPackage, {
      initialDocuments: [{ url: pdfUrl }],
    }),
    createPluginRegistration(ViewportPluginPackage),
    createPluginRegistration(ScrollPluginPackage, {
      defaultStrategy: scrollStrategy,
      defaultPageGap: 16,
    }),
    createPluginRegistration(RenderPluginPackage),
    createPluginRegistration(SpreadPluginPackage, {
      defaultSpreadMode: SpreadMode.None,
    }),
    createPluginRegistration(InteractionManagerPluginPackage),
    createPluginRegistration(SelectionPluginPackage),
    createPluginRegistration(HistoryPluginPackage),
    createPluginRegistration(ZoomPluginPackage, {
      defaultZoomLevel: ZoomMode.FitPage,
      minZoom: 0.25,
      maxZoom: 4,
    }),
    createPluginRegistration(AnnotationPluginPackage, {
      annotationAuthor: 'User',
      autoCommit: true,
      selectAfterCreate: true,
    }),
  ], [pdfUrl, scrollStrategy]);

  // Force re-render when view mode changes
  const handleViewModeChange = useCallback(() => {
    setKey(k => k + 1);
  }, []);

  const handleAnnotationsChange = useCallback((annotations: unknown[]) => {
    onAnnotationsChange?.(annotations);
  }, [onAnnotationsChange]);

  if (engineLoading || !engine) {
    return (
      <div className={cn('flex items-center justify-center h-full bg-muted/30', className)}>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Loading PDF engine...</span>
        </div>
      </div>
    );
  }

  // Don't render if no PDF URL is provided
  if (!pdfUrl) {
    return (
      <div className={cn('flex items-center justify-center h-full bg-muted/30', className)}>
        <div className="text-center text-muted-foreground">
          <span>No PDF URL provided</span>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col h-full overflow-hidden', className)}>
      <style jsx global>{`
        .pdf-page canvas,
        .pdf-page img {
          -webkit-user-drag: none;
          user-drag: none;
          pointer-events: none;
        }
        .pdf-page {
          -webkit-user-drag: none;
        }
        .pdf-page [data-render-layer] {
          pointer-events: none;
        }
        .pdf-page [data-selection-layer],
        .pdf-page [data-annotation-layer] {
          pointer-events: auto;
        }
        .pdf-viewport-scroll {
          overflow: auto;
        }
      `}</style>
      <EmbedPDF key={key} engine={engine} plugins={plugins}>
        {({ activeDocumentId }) =>
          activeDocumentId ? (
            <>
              <AnnotationToolbar documentId={activeDocumentId} onViewModeChange={handleViewModeChange} />
              <AnnotationEventListener
                documentId={activeDocumentId}
                onChange={handleAnnotationsChange}
              />
              <DocumentContent documentId={activeDocumentId}>
                {({ isLoaded }) =>
                  isLoaded ? (
                    <PdfViewerContent documentId={activeDocumentId} />
                  ) : (
                    <div className="flex items-center justify-center flex-1">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>Loading PDF...</span>
                      </div>
                    </div>
                  )
                }
              </DocumentContent>
            </>
          ) : (
            <div className="flex items-center justify-center flex-1">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Initializing viewer...</span>
              </div>
            </div>
          )
        }
      </EmbedPDF>
    </div>
  );
}
