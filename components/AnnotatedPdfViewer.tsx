"use client";

import { useRef, useState, useCallback, useMemo, useEffect } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  PdfLoader,
  PdfHighlighter,
  TextHighlight,
  AreaHighlight,
  FreetextHighlight,
  ImageHighlight,
  DrawingHighlight,
  SignaturePad,
  useHighlightContainerContext,
  PdfHighlighterUtils,
  exportPdf,
  type Highlight,
  type NewHighlight,
  type ScaledPosition,
  type Content,
} from "react-pdf-highlighter-plus";
import "react-pdf-highlighter-plus/style/style.css";
import "pdfjs-dist/web/pdf_viewer.css";

// Configure PDF.js worker - must match pdfjs-dist version (4.4.168)
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
}
import {
  MousePointer2,
  Highlighter,
  Square,
  StickyNote,
  Pencil,
  Image as ImageIcon,
  Download,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Palette,
  X,
  FileText,
} from "lucide-react";
import { Button } from "./ui/button";

// Annotation modes
type AnnotationMode =
  | "select"
  | "text"
  | "area"
  | "freetext"
  | "draw"
  | "image";

// Highlight colors
const HIGHLIGHT_COLORS = [
  { name: "Yellow", value: "rgba(255, 226, 143, 1)", bg: "rgba(255, 226, 143, 0.4)" },
  { name: "Green", value: "rgba(134, 239, 172, 1)", bg: "rgba(134, 239, 172, 0.4)" },
  { name: "Blue", value: "rgba(147, 197, 253, 1)", bg: "rgba(147, 197, 253, 0.4)" },
  { name: "Pink", value: "rgba(249, 168, 212, 1)", bg: "rgba(249, 168, 212, 0.4)" },
  { name: "Orange", value: "rgba(253, 186, 116, 1)", bg: "rgba(253, 186, 116, 0.4)" },
];

// Drawing stroke colors
const STROKE_COLORS = [
  { name: "Red", value: "#ef4444" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Green", value: "#22c55e" },
  { name: "Black", value: "#000000" },
  { name: "Orange", value: "#f97316" },
];

interface AnnotatedPdfViewerProps {
  pdfUrl: string;
  onLoadSuccess?: () => void;
  initialHighlights?: Highlight[];
  onHighlightsChange?: (highlights: Highlight[]) => void;
}

// Generate unique ID for highlights
const generateId = () => `highlight-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

export function AnnotatedPdfViewer({
  pdfUrl,
  onLoadSuccess,
  initialHighlights = [],
  onHighlightsChange,
}: AnnotatedPdfViewerProps) {
  // State
  const [highlights, setHighlights] = useState<Highlight[]>(initialHighlights);
  const [mode, setMode] = useState<AnnotationMode>("select");
  const [selectedColor, setSelectedColor] = useState(HIGHLIGHT_COLORS[0]);
  const [strokeColor, setStrokeColor] = useState(STROKE_COLORS[0].value);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [signaturePadOpen, setSignaturePadOpen] = useState(false);
  const [pendingImagePosition, setPendingImagePosition] = useState<ScaledPosition | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [scrolledToHighlightId, setScrolledToHighlightId] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [singlePageMode, setSinglePageMode] = useState(false);

  // Refs
  const highlighterUtilsRef = useRef<PdfHighlighterUtils | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Update highlights and notify parent
  const updateHighlights = useCallback(
    (newHighlights: Highlight[]) => {
      setHighlights(newHighlights);
      onHighlightsChange?.(newHighlights);
    },
    [onHighlightsChange]
  );

  // Add a new highlight
  const addHighlight = useCallback(
    (highlight: NewHighlight) => {
      const newHighlight: Highlight = {
        ...highlight,
        id: generateId(),
      };
      updateHighlights([...highlights, newHighlight]);
    },
    [highlights, updateHighlights]
  );

  // Update an existing highlight
  const updateHighlight = useCallback(
    (id: string, updates: Partial<Highlight>) => {
      updateHighlights(
        highlights.map((h) => (h.id === id ? { ...h, ...updates } : h))
      );
    },
    [highlights, updateHighlights]
  );

  // Delete a highlight
  const deleteHighlight = useCallback(
    (id: string) => {
      updateHighlights(highlights.filter((h) => h.id !== id));
    },
    [highlights, updateHighlights]
  );

  // Handle text selection completion
  const handleSelection = useCallback(
    (selection: {
      content: Content;
      position: ScaledPosition;
      makeGhostHighlight: () => void;
      removeGhostHighlight: () => void;
    }) => {
      if (mode === "select") return;

      selection.makeGhostHighlight();

      const newHighlight: NewHighlight = {
        position: selection.position,
        content: selection.content,
        type: "text",
        style: {
          background: selectedColor.bg,
        },
        comment: { text: "", emoji: "" },
      };

      addHighlight(newHighlight);
      selection.removeGhostHighlight();
    },
    [mode, selectedColor, addHighlight]
  );

  // Handle area selection completion
  const handleAreaSelection = useCallback(
    (selection: {
      position: ScaledPosition;
      content?: Content;
      makeGhostHighlight: () => void;
      removeGhostHighlight: () => void;
    }) => {
      selection.makeGhostHighlight();

      const newHighlight: NewHighlight = {
        position: selection.position,
        content: selection.content || { image: "" },
        type: "area",
        style: {
          background: selectedColor.bg,
        },
        comment: { text: "", emoji: "" },
      };

      addHighlight(newHighlight);
      selection.removeGhostHighlight();
    },
    [selectedColor, addHighlight]
  );

  // Handle freetext creation
  const handleFreetextClick = useCallback(
    (position: ScaledPosition) => {
      const newHighlight: NewHighlight = {
        position,
        content: { text: "Click to edit..." },
        type: "freetext",
        style: {
          color: "#333333",
          background: "#ffffc8",
          fontSize: "14px",
        },
        comment: { text: "", emoji: "" },
      };

      addHighlight(newHighlight);
    },
    [addHighlight]
  );

  // Handle drawing completion
  const handleDrawingComplete = useCallback(
    (position: ScaledPosition, dataUrl: string) => {
      const newHighlight: NewHighlight = {
        position,
        content: { image: dataUrl },
        type: "drawing",
        comment: { text: "", emoji: "" },
      };

      addHighlight(newHighlight);
    },
    [addHighlight]
  );

  // Handle image click (for image mode)
  const handleImageClick = useCallback(
    (position: ScaledPosition) => {
      setPendingImagePosition(position);
      setSignaturePadOpen(true);
    },
    []
  );

  // Handle signature/image completion
  const handleSignatureComplete = useCallback(
    (dataUrl: string) => {
      if (pendingImagePosition) {
        const newHighlight: NewHighlight = {
          position: pendingImagePosition,
          content: { image: dataUrl },
          type: "image",
          comment: { text: "", emoji: "" },
        };

        addHighlight(newHighlight);
        setPendingImagePosition(null);
      }
      setSignaturePadOpen(false);
    },
    [pendingImagePosition, addHighlight]
  );

  // Export PDF with annotations
  const handleExport = useCallback(async () => {
    if (isExporting) return;

    setIsExporting(true);
    try {
      const pdfBytes = await exportPdf(pdfUrl, highlights, {
        textHighlightColor: selectedColor.bg,
        areaHighlightColor: selectedColor.bg,
        onProgress: (current, total) => {
          console.log(`Exporting page ${current} of ${total}`);
        },
      });

      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "annotated-document.pdf";
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
    } finally {
      setIsExporting(false);
    }
  }, [pdfUrl, highlights, selectedColor, isExporting]);

  // Scroll to highlight
  const scrollToHighlight = useCallback((highlightId: string) => {
    setScrolledToHighlightId(highlightId);
    highlighterUtilsRef.current?.scrollToHighlight(highlightId);
  }, []);

  // Clear all highlights
  const clearAllHighlights = useCallback(() => {
    if (confirm("Are you sure you want to delete all annotations?")) {
      updateHighlights([]);
    }
  }, [updateHighlights]);

  // Navigate to a specific page
  const goToPage = useCallback((pageNumber: number) => {
    if (pageNumber < 1 || pageNumber > totalPages) return;
    setCurrentPage(pageNumber);

    // Scroll to the page in the PDF viewer
    if (containerRef.current) {
      const pageElement = containerRef.current.querySelector(
        `[data-page-number="${pageNumber}"], .page[data-page-number="${pageNumber}"]`
      ) as HTMLElement;
      if (pageElement) {
        pageElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [totalPages]);

  // Track current page based on scroll position
  useEffect(() => {
    if (!containerRef.current || totalPages === 0) return;

    const container = containerRef.current;

    const handleScroll = () => {
      const pages = container.querySelectorAll('[data-page-number], .page');
      if (pages.length === 0) return;

      let closestPage = 1;
      let closestDistance = Infinity;

      pages.forEach((page) => {
        const rect = page.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const distance = Math.abs(rect.top - containerRect.top);

        if (distance < closestDistance) {
          closestDistance = distance;
          const pageNum = parseInt(page.getAttribute('data-page-number') || '1', 10);
          if (!isNaN(pageNum)) {
            closestPage = pageNum;
          }
        }
      });

      if (closestPage !== currentPage) {
        setCurrentPage(closestPage);
      }
    };

    // Find the scrollable element (might be nested)
    const scrollContainer = container.querySelector('.PdfHighlighter') || container;
    scrollContainer.addEventListener('scroll', handleScroll);

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
    };
  }, [totalPages, currentPage]);

  // Group highlights by type for sidebar
  const groupedHighlights = useMemo(() => {
    return {
      text: highlights.filter((h) => h.type === "text"),
      area: highlights.filter((h) => h.type === "area"),
      freetext: highlights.filter((h) => h.type === "freetext"),
      drawing: highlights.filter((h) => h.type === "drawing"),
      image: highlights.filter((h) => h.type === "image"),
    };
  }, [highlights]);

  return (
    <div className="flex h-full w-full bg-background min-h-0 overflow-hidden">
      {/* Sidebar */}
      {showSidebar && (
        <div className="w-72 border-r border-border bg-muted/30 flex flex-col overflow-hidden min-h-0 flex-shrink-0">
          {/* Sidebar Header */}
          <div className="p-3 border-b border-border flex items-center justify-between">
            <h3 className="font-semibold text-sm">Annotations</h3>
            <div className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground">
                {highlights.length} total
              </span>
              {highlights.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearAllHighlights}
                  className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                  title="Clear all annotations"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Sidebar Content */}
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {highlights.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No annotations yet</p>
                <p className="text-xs mt-1">Select text or use tools to annotate</p>
              </div>
            ) : (
              <>
                {/* Text Highlights */}
                {groupedHighlights.text.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                      <Highlighter className="h-3 w-3" />
                      Text Highlights ({groupedHighlights.text.length})
                    </h4>
                    <div className="space-y-1">
                      {groupedHighlights.text.map((h) => (
                        <HighlightItem
                          key={h.id}
                          highlight={h}
                          isActive={scrolledToHighlightId === h.id}
                          onClick={() => scrollToHighlight(h.id)}
                          onDelete={() => deleteHighlight(h.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Area Highlights */}
                {groupedHighlights.area.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                      <Square className="h-3 w-3" />
                      Area Highlights ({groupedHighlights.area.length})
                    </h4>
                    <div className="space-y-1">
                      {groupedHighlights.area.map((h) => (
                        <HighlightItem
                          key={h.id}
                          highlight={h}
                          isActive={scrolledToHighlightId === h.id}
                          onClick={() => scrollToHighlight(h.id)}
                          onDelete={() => deleteHighlight(h.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Freetext Notes */}
                {groupedHighlights.freetext.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                      <StickyNote className="h-3 w-3" />
                      Notes ({groupedHighlights.freetext.length})
                    </h4>
                    <div className="space-y-1">
                      {groupedHighlights.freetext.map((h) => (
                        <HighlightItem
                          key={h.id}
                          highlight={h}
                          isActive={scrolledToHighlightId === h.id}
                          onClick={() => scrollToHighlight(h.id)}
                          onDelete={() => deleteHighlight(h.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Drawings */}
                {groupedHighlights.drawing.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                      <Pencil className="h-3 w-3" />
                      Drawings ({groupedHighlights.drawing.length})
                    </h4>
                    <div className="space-y-1">
                      {groupedHighlights.drawing.map((h) => (
                        <HighlightItem
                          key={h.id}
                          highlight={h}
                          isActive={scrolledToHighlightId === h.id}
                          onClick={() => scrollToHighlight(h.id)}
                          onDelete={() => deleteHighlight(h.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Images */}
                {groupedHighlights.image.length > 0 && (
                  <div>
                    <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                      <ImageIcon className="h-3 w-3" />
                      Images ({groupedHighlights.image.length})
                    </h4>
                    <div className="space-y-1">
                      {groupedHighlights.image.map((h) => (
                        <HighlightItem
                          key={h.id}
                          highlight={h}
                          isActive={scrolledToHighlightId === h.id}
                          onClick={() => scrollToHighlight(h.id)}
                          onDelete={() => deleteHighlight(h.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Export Button */}
          <div className="p-3 border-t border-border">
            <Button
              onClick={handleExport}
              disabled={isExporting || highlights.length === 0}
              className="w-full gap-2"
              size="sm"
            >
              <Download className="h-4 w-4" />
              {isExporting ? "Exporting..." : "Export PDF"}
            </Button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden min-h-0 min-w-0">
        {/* Toolbar */}
        <div className="border-b border-border bg-muted/30 p-2 flex items-center gap-2 flex-wrap">
          {/* Sidebar Toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSidebar(!showSidebar)}
            className="h-8 w-8 p-0"
            title={showSidebar ? "Hide sidebar" : "Show sidebar"}
          >
            {showSidebar ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </Button>

          <div className="w-px h-6 bg-border" />

          {/* Mode Selection */}
          <div className="flex items-center gap-1">
            <ToolbarButton
              icon={MousePointer2}
              label="Select"
              active={mode === "select"}
              onClick={() => setMode("select")}
            />
            <ToolbarButton
              icon={Highlighter}
              label="Highlight"
              active={mode === "text"}
              onClick={() => setMode("text")}
            />
            <ToolbarButton
              icon={Square}
              label="Area"
              active={mode === "area"}
              onClick={() => setMode("area")}
            />
            <ToolbarButton
              icon={StickyNote}
              label="Note"
              active={mode === "freetext"}
              onClick={() => setMode("freetext")}
            />
            <ToolbarButton
              icon={Pencil}
              label="Draw"
              active={mode === "draw"}
              onClick={() => setMode("draw")}
            />
            <ToolbarButton
              icon={ImageIcon}
              label="Image"
              active={mode === "image"}
              onClick={() => setMode("image")}
            />
          </div>

          <div className="w-px h-6 bg-border" />

          {/* Color Picker */}
          <div className="relative">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowColorPicker(!showColorPicker)}
              className="h-8 gap-2"
              title="Highlight color"
            >
              <div
                className="w-4 h-4 rounded border border-border"
                style={{ backgroundColor: selectedColor.value }}
              />
              <Palette className="h-3.5 w-3.5" />
            </Button>

            {showColorPicker && (
              <div className="absolute top-full left-0 mt-1 p-2 bg-popover border border-border rounded-md shadow-lg z-50">
                <div className="flex gap-1 mb-2">
                  {HIGHLIGHT_COLORS.map((color) => (
                    <button
                      key={color.name}
                      onClick={() => {
                        setSelectedColor(color);
                        setShowColorPicker(false);
                      }}
                      className={`w-6 h-6 rounded border-2 ${
                        selectedColor.name === color.name
                          ? "border-primary"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.name}
                    />
                  ))}
                </div>
                {mode === "draw" && (
                  <>
                    <div className="text-xs text-muted-foreground mb-1">Stroke</div>
                    <div className="flex gap-1 mb-2">
                      {STROKE_COLORS.map((color) => (
                        <button
                          key={color.name}
                          onClick={() => setStrokeColor(color.value)}
                          className={`w-6 h-6 rounded border-2 ${
                            strokeColor === color.value
                              ? "border-primary"
                              : "border-transparent"
                          }`}
                          style={{ backgroundColor: color.value }}
                          title={color.name}
                        />
                      ))}
                    </div>
                    <div className="text-xs text-muted-foreground mb-1">Width</div>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      value={strokeWidth}
                      onChange={(e) => setStrokeWidth(parseInt(e.target.value))}
                      className="w-full"
                    />
                  </>
                )}
              </div>
            )}
          </div>

          <div className="w-px h-6 bg-border" />

          {/* Page Navigation */}
          {totalPages > 0 && (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="h-8 w-8 p-0"
                title="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-muted-foreground min-w-[60px] text-center">
                {currentPage} / {totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="h-8 w-8 p-0"
                title="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          <div className="flex-1" />

          {/* Mode indicator */}
          <span className="text-xs text-muted-foreground">
            Mode: <span className="font-medium capitalize">{mode}</span>
          </span>
        </div>

        {/* PDF Viewer */}
        <div className="flex-1 overflow-hidden relative min-h-0 h-full" ref={containerRef}>
          {pdfError && (
            <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
              <div className="text-center p-4">
                <p className="text-destructive font-medium">Failed to load PDF</p>
                <p className="text-sm text-muted-foreground mt-1">{pdfError}</p>
              </div>
            </div>
          )}
          <PdfLoader
            document={pdfUrl}
            onError={(error: Error) => {
              console.error("PDF load error:", error);
              setPdfError(error?.message || "Unknown error loading PDF");
            }}
          >
            {(pdfDocument) => {
              // Get total pages from the PDF document
              if (pdfDocument.numPages !== totalPages) {
                setTotalPages(pdfDocument.numPages);
              }
              return (
              <PdfHighlighter
                pdfDocument={pdfDocument}
                highlights={highlights}
                enableAreaSelection={() => mode === "area"}
                enableFreetextCreation={() => mode === "freetext"}
                enableDrawingCreation={() => mode === "draw"}
                onSelection={handleSelection}
                onAreaSelection={handleAreaSelection}
                onFreetextClick={handleFreetextClick}
                onDrawingComplete={handleDrawingComplete}
                onImageClick={mode === "image" ? handleImageClick : undefined}
                drawingConfig={{
                  strokeColor,
                  strokeWidth,
                }}
                utilsRef={(utils) => {
                  highlighterUtilsRef.current = utils;
                  if (utils && onLoadSuccess) {
                    onLoadSuccess();
                  }
                }}
              >
                <HighlightContainer
                  onUpdate={updateHighlight}
                  onDelete={deleteHighlight}
                  scrolledToId={scrolledToHighlightId}
                />
              </PdfHighlighter>
              );
            }}
          </PdfLoader>
        </div>
      </div>

      {/* Signature Pad Modal */}
      <SignaturePad
        isOpen={signaturePadOpen}
        onComplete={handleSignatureComplete}
        onClose={() => {
          setSignaturePadOpen(false);
          setPendingImagePosition(null);
        }}
      />
    </div>
  );
}

// Toolbar Button Component
function ToolbarButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={active ? "secondary" : "ghost"}
      size="sm"
      onClick={onClick}
      className={`h-8 gap-1.5 ${active ? "bg-primary/10 text-primary" : ""}`}
      title={label}
    >
      <Icon className="h-4 w-4" />
      <span className="hidden sm:inline text-xs">{label}</span>
    </Button>
  );
}

// Highlight Container Component
function HighlightContainer({
  onUpdate,
  onDelete,
  scrolledToId,
}: {
  onUpdate: (id: string, updates: Partial<Highlight>) => void;
  onDelete: (id: string) => void;
  scrolledToId: string | null;
}) {
  const { highlight, isScrolledTo } = useHighlightContainerContext();
  const [showTip, setShowTip] = useState(false);

  const isActive = isScrolledTo || highlight.id === scrolledToId;

  const handlePositionChange = (position: ScaledPosition) => {
    onUpdate(highlight.id, { position });
  };

  const handleTextChange = (text: string) => {
    onUpdate(highlight.id, { content: { ...highlight.content, text } });
  };

  const commonProps = {
    highlight,
    isScrolledTo: isActive,
    onMouseEnter: () => setShowTip(true),
    onMouseLeave: () => setShowTip(false),
  };

  // Render highlight tip on hover
  const renderTip = () => {
    if (!showTip) return null;

    return (
      <div className="absolute -top-8 left-0 z-50 bg-popover border border-border rounded shadow-lg px-2 py-1 flex items-center gap-2 text-xs whitespace-nowrap">
        {highlight.type === "text" && highlight.content.text && (
          <span className="max-w-[200px] truncate">{highlight.content.text}</span>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(highlight.id);
          }}
          className="text-destructive hover:text-destructive/80"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  };

  switch (highlight.type) {
    case "text":
      return (
        <div className="relative">
          {renderTip()}
          <TextHighlight
            {...commonProps}
            style={{
              background: highlight.style?.background || "rgba(255, 226, 143, 0.4)",
            }}
          />
        </div>
      );

    case "area":
      return (
        <div className="relative">
          {renderTip()}
          <AreaHighlight
            {...commonProps}
            onChange={handlePositionChange}
            style={{
              background: highlight.style?.background || "rgba(255, 226, 143, 0.4)",
            }}
          />
        </div>
      );

    case "freetext":
      return (
        <FreetextHighlight
          {...commonProps}
          onChange={handlePositionChange}
          onTextChange={handleTextChange}
          color={highlight.style?.color || "#333333"}
          backgroundColor={highlight.style?.background || "#ffffc8"}
          fontSize={highlight.style?.fontSize || "14px"}
        />
      );

    case "drawing":
      return (
        <div className="relative">
          {renderTip()}
          <DrawingHighlight {...commonProps} onChange={handlePositionChange} />
        </div>
      );

    case "image":
      return (
        <div className="relative">
          {renderTip()}
          <ImageHighlight {...commonProps} onChange={handlePositionChange} />
        </div>
      );

    default:
      return null;
  }
}

// Sidebar Highlight Item
function HighlightItem({
  highlight,
  isActive,
  onClick,
  onDelete,
}: {
  highlight: Highlight;
  isActive: boolean;
  onClick: () => void;
  onDelete: () => void;
}) {
  const getPreviewText = () => {
    if (highlight.type === "text" && highlight.content.text) {
      return highlight.content.text.slice(0, 50) + (highlight.content.text.length > 50 ? "..." : "");
    }
    if (highlight.type === "freetext" && highlight.content.text) {
      return highlight.content.text.slice(0, 50) + (highlight.content.text.length > 50 ? "..." : "");
    }
    if (highlight.type === "area") {
      return "Area selection";
    }
    if (highlight.type === "drawing") {
      return "Freehand drawing";
    }
    if (highlight.type === "image") {
      return "Image/Signature";
    }
    return "Annotation";
  };

  return (
    <div
      onClick={onClick}
      className={`p-2 rounded cursor-pointer text-xs transition-colors group ${
        isActive
          ? "bg-primary/10 border border-primary/30"
          : "bg-background hover:bg-muted border border-transparent"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-foreground flex-1 line-clamp-2">{getPreviewText()}</p>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive/80 transition-opacity"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="flex items-center gap-2 mt-1 text-muted-foreground">
        <span>Page {highlight.position.pageNumber}</span>
        {highlight.style?.background && (
          <div
            className="w-3 h-3 rounded"
            style={{ backgroundColor: highlight.style.background }}
          />
        )}
      </div>
    </div>
  );
}
