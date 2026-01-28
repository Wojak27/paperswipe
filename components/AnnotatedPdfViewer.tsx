"use client";

import { useRef, useState, useCallback, useMemo, useEffect } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  PdfLoader,
  PdfHighlighter,
  TextHighlight,
  AreaHighlight,
  FreetextHighlight,
  MonitoredHighlightContainer,
  useHighlightContainerContext,
  usePdfHighlighterContext,
  PdfHighlighterUtils,
  exportPdf,
  type Highlight,
  type NewHighlight,
  type ScaledPosition,
  type Content,
  type Tip,
} from "react-pdf-highlighter-plus";
import "pdfjs-dist/web/pdf_viewer.css";
import "react-pdf-highlighter-plus/style/style.css";

// Configure PDF.js worker - must match pdfjs-dist version (4.4.168)
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
}
import {
  MousePointer2,
  Highlighter,
  Square,
  StickyNote,
  Download,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  FileText,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  LayoutGrid,
  List,
  MessageSquare,
} from "lucide-react";
import { Button } from "./ui/button";

// Annotation modes
type AnnotationMode = "select" | "text" | "area" | "freetext";

// Highlight colors
const HIGHLIGHT_COLORS = [
  {
    name: "Yellow",
    value: "rgba(255, 226, 143, 1)",
    bg: "rgba(255, 226, 143, 0.4)",
  },
  {
    name: "Green",
    value: "rgba(134, 239, 172, 1)",
    bg: "rgba(134, 239, 172, 0.4)",
  },
  {
    name: "Blue",
    value: "rgba(147, 197, 253, 1)",
    bg: "rgba(147, 197, 253, 0.4)",
  },
  {
    name: "Pink",
    value: "rgba(249, 168, 212, 1)",
    bg: "rgba(249, 168, 212, 0.4)",
  },
  {
    name: "Orange",
    value: "rgba(253, 186, 116, 1)",
    bg: "rgba(253, 186, 116, 0.4)",
  },
];

interface AnnotatedPdfViewerProps {
  pdfUrl: string;
  onLoadSuccess?: () => void;
  initialHighlights?: Highlight[];
  onHighlightsChange?: (highlights: Highlight[]) => void;
}

// Generate unique ID for highlights
const generateId = () =>
  `highlight-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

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
  const [showSidebar, setShowSidebar] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [scrolledToHighlightId, setScrolledToHighlightId] = useState<
    string | null
  >(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfScaleValue, setPdfScaleValue] = useState<number | "page-fit">("page-fit");
  const [sidebarTab, setSidebarTab] = useState<"pages" | "outline" | "annotations">("pages");
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [outline, setOutline] = useState<Array<{ title: string; pageNumber: number; level: number }>>([]);
  const [loadingThumbnails, setLoadingThumbnails] = useState(false);

  // Refs
  const highlighterUtilsRef = useRef<PdfHighlighterUtils | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocumentRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  // Update highlights and notify parent
  const updateHighlights = useCallback(
    (newHighlights: Highlight[]) => {
      setHighlights(newHighlights);
      onHighlightsChange?.(newHighlights);
    },
    [onHighlightsChange],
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
    [highlights, updateHighlights],
  );

  // Update an existing highlight
  const updateHighlight = useCallback(
    (id: string, updates: Partial<Highlight>) => {
      updateHighlights(
        highlights.map((h) => (h.id === id ? { ...h, ...updates } : h)),
      );
    },
    [highlights, updateHighlights],
  );

  // Delete a highlight
  const deleteHighlight = useCallback(
    (id: string) => {
      updateHighlights(highlights.filter((h) => h.id !== id));
    },
    [highlights, updateHighlights],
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
    [addHighlight],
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
  const scrollToHighlight = useCallback(
    (highlightId: string) => {
      // Find the highlight and verify it has a valid position
      const highlight = highlights.find((h) => h.id === highlightId);
      if (!highlight?.position?.boundingRect) {
        console.warn(
          "Cannot scroll to highlight: invalid position",
          highlightId,
        );
        return;
      }

      setScrolledToHighlightId(highlightId);
      try {
        highlighterUtilsRef.current?.scrollToHighlight(highlightId);
      } catch (error) {
        console.warn("Failed to scroll to highlight:", error);
      }
    },
    [highlights],
  );

  // Clear all highlights
  const clearAllHighlights = useCallback(() => {
    if (confirm("Are you sure you want to delete all annotations?")) {
      updateHighlights([]);
    }
  }, [updateHighlights]);

  // Navigate to a specific page
  const goToPage = useCallback(
    (pageNumber: number) => {
      if (pageNumber < 1 || pageNumber > totalPages) return;
      setCurrentPage(pageNumber);

      // Scroll to the page in the PDF viewer
      if (containerRef.current) {
        const pageElement = containerRef.current.querySelector(
          `[data-page-number="${pageNumber}"], .page[data-page-number="${pageNumber}"]`,
        ) as HTMLElement;
        if (pageElement) {
          pageElement.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    },
    [totalPages],
  );

  // Zoom handlers
  const handleZoomIn = useCallback(() => {
    setPdfScaleValue((prev) => {
      const currentScale = prev === "page-fit" ? 1 : prev;
      return Math.min(currentScale + 0.25, 3);
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setPdfScaleValue((prev) => {
      const currentScale = prev === "page-fit" ? 1 : prev;
      return Math.max(currentScale - 0.25, 0.5);
    });
  }, []);

  const handleZoomReset = useCallback(() => {
    setPdfScaleValue("page-fit");
  }, []);

  // Generate thumbnails from PDF document
  const generateThumbnails = useCallback(async (pdfDoc: pdfjsLib.PDFDocumentProxy) => {
    if (loadingThumbnails || thumbnails.length > 0) return;
    setLoadingThumbnails(true);

    const thumbs: string[] = [];
    const scale = 0.5; // Higher resolution for crisp thumbnails

    try {
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) continue;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        await page.render({
          canvasContext: context,
          viewport,
        }).promise;

        thumbs.push(canvas.toDataURL("image/jpeg", 0.7));
      }
      setThumbnails(thumbs);
    } catch (error) {
      console.error("Error generating thumbnails:", error);
    } finally {
      setLoadingThumbnails(false);
    }
  }, [loadingThumbnails, thumbnails.length]);

  // Extract outline from PDF document
  const extractOutline = useCallback(async (pdfDoc: pdfjsLib.PDFDocumentProxy) => {
    try {
      const pdfOutline = await pdfDoc.getOutline();
      if (!pdfOutline) {
        setOutline([]);
        return;
      }

      const flattenOutline = async (
        items: pdfjsLib.OutlineNode[],
        level: number = 0
      ): Promise<Array<{ title: string; pageNumber: number; level: number }>> => {
        const result: Array<{ title: string; pageNumber: number; level: number }> = [];

        for (const item of items) {
          let pageNumber = 1;

          if (item.dest) {
            try {
              const dest = typeof item.dest === "string"
                ? await pdfDoc.getDestination(item.dest)
                : item.dest;

              if (dest && dest[0]) {
                const pageRef = dest[0];
                const pageIndex = await pdfDoc.getPageIndex(pageRef);
                pageNumber = pageIndex + 1;
              }
            } catch {
              // Keep default pageNumber
            }
          }

          result.push({
            title: item.title,
            pageNumber,
            level,
          });

          if (item.items && item.items.length > 0) {
            const children = await flattenOutline(item.items, level + 1);
            result.push(...children);
          }
        }

        return result;
      };

      const flatOutline = await flattenOutline(pdfOutline);
      setOutline(flatOutline);
    } catch (error) {
      console.error("Error extracting outline:", error);
      setOutline([]);
    }
  }, []);

  // Track current page based on scroll position
  useEffect(() => {
    if (!containerRef.current || totalPages === 0) return;

    const container = containerRef.current;

    const handleScroll = () => {
      const pages = container.querySelectorAll("[data-page-number], .page");
      if (pages.length === 0) return;

      let closestPage = 1;
      let closestDistance = Infinity;

      pages.forEach((page) => {
        const rect = page.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const distance = Math.abs(rect.top - containerRect.top);

        if (distance < closestDistance) {
          closestDistance = distance;
          const pageNum = parseInt(
            page.getAttribute("data-page-number") || "1",
            10,
          );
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
    const scrollContainer =
      container.querySelector(".PdfHighlighter") || container;
    scrollContainer.addEventListener("scroll", handleScroll);

    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
    };
  }, [totalPages, currentPage]);

  // Group highlights by type for sidebar
  const groupedHighlights = useMemo(() => {
    return {
      text: highlights.filter((h) => h.type === "text"),
      area: highlights.filter((h) => h.type === "area"),
      freetext: highlights.filter((h) => h.type === "freetext"),
    };
  }, [highlights]);

  return (
    <div className="flex h-full w-full bg-background min-h-0 overflow-hidden">
      {/* Sidebar - Inline with animation */}
      <div
        className={`h-full overflow-hidden transition-[width] duration-300 ease-in-out ${
          showSidebar ? "w-72" : "w-0"
        }`}
      >
        <div className="w-72 h-full border-r border-border bg-background flex flex-col">
          {/* Sidebar Header with Tabs */}
          <div className="border-b border-border">
            <div className="flex items-center justify-between p-2">
              <div className="flex gap-1">
                <button
                  onClick={() => setSidebarTab("pages")}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    sidebarTab === "pages"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted text-muted-foreground"
                  }`}
                  title="Page thumbnails"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Pages
                </button>
                <button
                  onClick={() => setSidebarTab("outline")}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    sidebarTab === "outline"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted text-muted-foreground"
                  }`}
                  title="Table of contents"
                >
                  <List className="h-3.5 w-3.5" />
                  Outline
                </button>
                <button
                  onClick={() => setSidebarTab("annotations")}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    sidebarTab === "annotations"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted text-muted-foreground"
                  }`}
                  title="Annotations"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  {highlights.length > 0 && (
                    <span className="text-[10px]">({highlights.length})</span>
                  )}
                </button>
              </div>
              <button
                onClick={() => setShowSidebar(false)}
                className="h-6 w-6 p-0 rounded hover:bg-muted flex items-center justify-center"
                title="Close sidebar"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Sidebar Content */}
          <div className="flex-1 overflow-y-auto">
            {/* Pages Tab */}
            {sidebarTab === "pages" && (
              <div className="p-2">
                {loadingThumbnails ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full mx-auto mb-2" />
                    <p>Loading pages...</p>
                  </div>
                ) : thumbnails.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <LayoutGrid className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No pages loaded</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {thumbnails.map((thumb, index) => (
                      <button
                        key={index}
                        onClick={() => goToPage(index + 1)}
                        className={`rounded border overflow-hidden transition-all hover:ring-2 hover:ring-primary ${
                          currentPage === index + 1
                            ? "ring-2 ring-primary border-primary"
                            : "border-border"
                        }`}
                      >
                        <img
                          src={thumb}
                          alt={`Page ${index + 1}`}
                          className="w-full h-auto"
                        />
                        <div className={`text-xs py-1.5 text-center border-t ${
                          currentPage === index + 1
                            ? "bg-primary/10 font-medium text-primary border-primary/20"
                            : "bg-muted/50 text-muted-foreground border-border"
                        }`}>
                          {index + 1}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Outline Tab */}
            {sidebarTab === "outline" && (
              <div className="p-2">
                {outline.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <List className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No outline available</p>
                    <p className="text-xs mt-1">This PDF has no table of contents</p>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {outline.map((item, index) => (
                      <button
                        key={index}
                        onClick={() => goToPage(item.pageNumber)}
                        className={`w-full text-left px-2 py-2 rounded text-xs hover:bg-muted transition-colors flex items-start gap-2 ${
                          currentPage === item.pageNumber ? "bg-primary/10 text-primary" : ""
                        }`}
                        style={{ paddingLeft: `${8 + item.level * 16}px` }}
                      >
                        <FileText className={`h-3.5 w-3.5 flex-shrink-0 mt-0.5 ${item.level === 0 ? "opacity-70" : "opacity-40"}`} />
                        <div className="flex-1 min-w-0">
                          <span className={`line-clamp-2 ${item.level === 0 ? "font-medium" : ""}`}>
                            {item.title}
                          </span>
                          <span className="text-muted-foreground text-[10px] ml-1">
                            p. {item.pageNumber}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Annotations Tab */}
            {sidebarTab === "annotations" && (
              <div className="p-2 space-y-3">
                {highlights.length > 0 && (
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs text-muted-foreground">
                      {highlights.length} annotation{highlights.length !== 1 ? "s" : ""}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearAllHighlights}
                      className="h-6 px-2 text-xs text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3 w-3 mr-1" />
                      Clear all
                    </Button>
                  </div>
                )}
                {highlights.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p>No annotations yet</p>
                    <p className="text-xs mt-1">
                      Select text or use tools to annotate
                    </p>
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
                  </>
                )}
              </div>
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
      </div>

      {/* Main Content */}
      <div className="flex-1 h-full flex flex-col overflow-hidden min-h-0">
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
              icon={Square}
              label="Area"
              active={mode === "area"}
              onClick={() => setMode("area")}
            />
          </div>

          {/* Spacer to push pagination to center */}
          <div className="flex-1" />

          {/* Page Navigation - Centered */}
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

          {/* Spacer to push zoom to right */}
          <div className="flex-1" />

          {/* Zoom Controls - Right aligned */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomOut}
              disabled={typeof pdfScaleValue === "number" && pdfScaleValue <= 0.5}
              className="h-8 w-8 p-0"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomReset}
              className="h-8 px-2 text-xs min-w-[50px]"
              title="Fit to page"
            >
              {pdfScaleValue === "page-fit" ? "Fit" : `${Math.round(pdfScaleValue * 100)}%`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomIn}
              disabled={typeof pdfScaleValue === "number" && pdfScaleValue >= 3}
              className="h-8 w-8 p-0"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* PDF Viewer */}
        <div
          className="flex-1 overflow-hidden relative min-h-0 h-full"
          ref={containerRef}
        >
          {pdfError && (
            <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
              <div className="text-center p-4">
                <p className="text-destructive font-medium">
                  Failed to load PDF
                </p>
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
              // Store the PDF document reference and generate thumbnails/outline
              if (!pdfDocumentRef.current || pdfDocumentRef.current !== pdfDocument) {
                pdfDocumentRef.current = pdfDocument;
                // Generate thumbnails and extract outline asynchronously
                generateThumbnails(pdfDocument);
                extractOutline(pdfDocument);
              }
              return (
                <PdfHighlighter
                  pdfDocument={pdfDocument}
                  highlights={highlights}
                  pdfScaleValue={pdfScaleValue}
                  enableAreaSelection={() => mode === "area"}
                  enableFreetextCreation={() => mode === "freetext"}
                  onFreetextClick={handleFreetextClick}
                  selectionTip={
                    <SelectionTip
                      addHighlight={addHighlight}
                      selectedColor={selectedColor}
                      setSelectedColor={setSelectedColor}
                    />
                  }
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

// Selection Tip Component - shown when text/area is selected
function SelectionTip({
  addHighlight,
  selectedColor: initialColor,
  setSelectedColor: setParentColor,
}: {
  addHighlight: (highlight: NewHighlight) => void;
  selectedColor: { name: string; value: string; bg: string };
  setSelectedColor: (color: { name: string; value: string; bg: string }) => void;
}) {
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState("");
  // Track color locally to avoid stale prop issues
  const [localColor, setLocalColor] = useState(initialColor);
  const selectionRef = useRef<{
    content: Content;
    position: ScaledPosition;
    type: "text" | "area";
  } | null>(null);

  const {
    getCurrentSelection,
    removeGhostHighlight,
    setTip,
  } = usePdfHighlighterContext();

  // Capture selection immediately when tip is shown
  useEffect(() => {
    const selection = getCurrentSelection();
    if (selection) {
      selectionRef.current = {
        content: selection.content,
        position: selection.position,
        type: selection.type as "text" | "area",
      };
      selection.makeGhostHighlight?.();
    }
  }, [getCurrentSelection]);

  // Update both local and parent color
  const handleColorChange = (color: { name: string; value: string; bg: string }) => {
    setLocalColor(color);
    setParentColor(color);
  };

  const handleQuickHighlight = () => {
    if (!selectionRef.current) return;

    const newHighlight: NewHighlight = {
      position: selectionRef.current.position,
      content: selectionRef.current.content,
      type: selectionRef.current.type,
      style: { background: localColor.bg },
      comment: { text: "", emoji: "" },
    };

    addHighlight(newHighlight);
    removeGhostHighlight();
    setTip(null);
  };

  const handleShowNoteInput = () => {
    if (!selectionRef.current) return;
    setShowNoteInput(true);
  };

  const handleConfirmWithNote = () => {
    if (!selectionRef.current) return;

    const newHighlight: NewHighlight = {
      position: selectionRef.current.position,
      content: selectionRef.current.content,
      type: selectionRef.current.type,
      style: { background: localColor.bg },
      comment: { text: noteText, emoji: "" },
    };

    addHighlight(newHighlight);
    removeGhostHighlight();
    setTip(null);
    setNoteText("");
    setShowNoteInput(false);
  };

  const handleCancel = () => {
    removeGhostHighlight();
    setTip(null);
    setNoteText("");
    setShowNoteInput(false);
  };

  if (showNoteInput) {
    return (
      <div
        className="bg-popover border border-border rounded-lg shadow-xl p-3 w-72"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Add Highlight</span>
            <button
              onClick={handleCancel}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectionRef.current?.type === "text" && selectionRef.current.content.text && (
            <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded max-h-16 overflow-y-auto">
              "{selectionRef.current.content.text.slice(0, 100)}
              {selectionRef.current.content.text.length > 100 ? "..." : ""}"
            </div>
          )}

          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Add a note..."
            className="w-full h-20 text-sm p-2 border border-border rounded bg-background resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
            autoFocus
          />

          <div className="flex items-center justify-between">
            <div className="flex gap-1">
              {HIGHLIGHT_COLORS.map((color) => (
                <button
                  key={color.name}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleColorChange(color);
                  }}
                  className={`w-5 h-5 rounded border-2 ${
                    localColor.name === color.name
                      ? "border-primary"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleCancel}
                className="h-7 px-3 text-xs rounded hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmWithNote}
                className="h-7 px-3 text-xs rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="bg-popover border border-border rounded-lg shadow-xl p-2 flex items-center gap-2"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Color options */}
      <div className="flex gap-1">
        {HIGHLIGHT_COLORS.map((color) => (
          <button
            key={color.name}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleColorChange(color);
            }}
            className={`w-5 h-5 rounded border-2 transition-transform hover:scale-110 ${
              localColor.name === color.name
                ? "border-primary"
                : "border-transparent"
            }`}
            style={{ backgroundColor: color.value }}
            title={color.name}
          />
        ))}
      </div>
      <div className="w-px h-5 bg-border" />
      {/* Quick highlight button */}
      <button
        onClick={handleQuickHighlight}
        className="h-7 px-3 text-xs rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1"
        title="Quick highlight"
      >
        <Highlighter className="h-3 w-3" />
        Highlight
      </button>
      {/* Add note button */}
      <button
        onClick={handleShowNoteInput}
        className="h-7 px-3 text-xs rounded hover:bg-muted transition-colors flex items-center gap-1"
        title="Add note"
      >
        <StickyNote className="h-3 w-3" />
        Note
      </button>
      {/* Cancel button */}
      <button
        onClick={handleCancel}
        className="h-7 w-7 flex items-center justify-center rounded hover:bg-muted transition-colors text-muted-foreground"
        title="Cancel"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

// Highlight Popup Component for tips
function HighlightPopup({
  highlight,
  onUpdate,
  onDelete,
}: {
  highlight: Highlight;
  onUpdate: (id: string, updates: Partial<Highlight>) => void;
  onDelete: (id: string) => void;
}) {
  const { setTip } = usePdfHighlighterContext();
  const hasNote = highlight.comment?.text && highlight.comment.text.length > 0;
  const currentColor =
    highlight.style?.background || "rgba(255, 226, 143, 0.4)";

  const handleColorChange = (colorBg: string) => {
    onUpdate(highlight.id, {
      style: { ...highlight.style, background: colorBg },
    });
  };

  const handleDelete = () => {
    setTip(null); // Hide the popup first
    onDelete(highlight.id);
  };

  return (
    <div className="bg-popover border border-border rounded-lg shadow-xl p-2 text-xs">
      {/* Color options and delete */}
      <div className="flex items-center gap-2 mb-2">
        {/* Color picker */}
        <div className="flex gap-1">
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color.name}
              onClick={(e) => {
                e.stopPropagation();
                handleColorChange(color.bg);
              }}
              className={`w-5 h-5 rounded border-2 transition-transform hover:scale-110 ${
                currentColor === color.bg
                  ? "border-primary"
                  : "border-transparent"
              }`}
              style={{ backgroundColor: color.value }}
              title={color.name}
            />
          ))}
        </div>

        <div className="w-px h-5 bg-border" />

        {/* Delete button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleDelete();
          }}
          className="p-1 rounded hover:bg-destructive/10 text-destructive hover:text-destructive transition-colors"
          title="Delete annotation"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Text content */}
      <div className="max-w-[250px]">
        {hasNote && (
          <p className="font-medium text-foreground line-clamp-2">
            {highlight.comment?.text}
          </p>
        )}
        {highlight.type === "text" && highlight.content.text && (
          <p
            className={`text-muted-foreground line-clamp-2 ${hasNote ? "mt-1 text-[10px]" : ""}`}
          >
            {hasNote ? `"${highlight.content.text}"` : highlight.content.text}
          </p>
        )}
        {highlight.type === "area" && !hasNote && (
          <p className="text-muted-foreground">Area selection</p>
        )}
      </div>
    </div>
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
  };

  // Create tip for text and area highlights
  const highlightTip: Tip = {
    position: highlight.position,
    content: (
      <HighlightPopup
        highlight={highlight}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    ),
  };

  switch (highlight.type) {
    case "text":
      return (
        <MonitoredHighlightContainer highlightTip={highlightTip}>
          <TextHighlight
            {...commonProps}
            style={{
              background:
                highlight.style?.background || "rgba(255, 226, 143, 0.4)",
            }}
          />
        </MonitoredHighlightContainer>
      );

    case "area":
      return (
        <MonitoredHighlightContainer highlightTip={highlightTip}>
          <AreaHighlight
            {...commonProps}
            onChange={handlePositionChange}
            style={{
              background:
                highlight.style?.background || "rgba(255, 226, 143, 0.4)",
            }}
          />
        </MonitoredHighlightContainer>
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
  const hasNote = highlight.comment?.text && highlight.comment.text.length > 0;

  const getPreviewText = () => {
    // Show the note if it exists
    if (hasNote) {
      const noteText = highlight.comment!.text;
      return noteText.slice(0, 50) + (noteText.length > 50 ? "..." : "");
    }
    if (highlight.type === "text" && highlight.content.text) {
      return (
        highlight.content.text.slice(0, 50) +
        (highlight.content.text.length > 50 ? "..." : "")
      );
    }
    if (highlight.type === "freetext" && highlight.content.text) {
      return (
        highlight.content.text.slice(0, 50) +
        (highlight.content.text.length > 50 ? "..." : "")
      );
    }
    if (highlight.type === "area") {
      return "Area selection";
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
        <div className="flex-1 min-w-0">
          {hasNote && (
            <p className="text-foreground font-medium line-clamp-2">
              {getPreviewText()}
            </p>
          )}
          {!hasNote && (
            <p className="text-foreground line-clamp-2">{getPreviewText()}</p>
          )}
          {hasNote && highlight.type === "text" && highlight.content.text && (
            <p className="text-muted-foreground line-clamp-1 mt-0.5">
              "{highlight.content.text.slice(0, 30)}..."
            </p>
          )}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive/80 transition-opacity flex-shrink-0"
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
