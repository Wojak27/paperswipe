"use client";

import "@/lib/polyfills";
import { useRef, useState, useCallback, useMemo, useEffect } from "react";
import { useTheme } from "next-themes";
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
  type ScaledPosition,
  type Content,
  type Tip,
} from "react-pdf-highlighter-plus";

// Extended Highlight type with style and comment properties used in this app
type ExtendedHighlight = Highlight & {
  style?: {
    background?: string;
    color?: string;
    fontSize?: string;
  };
  comment?: {
    text: string;
    emoji: string;
  };
};

// NewHighlight is an ExtendedHighlight without an id (before assignment)
type NewHighlight = Omit<ExtendedHighlight, "id">;

// Local type for PDF outline nodes (not exported from pdfjs-dist)
interface PdfOutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items?: PdfOutlineNode[];
}
import "pdfjs-dist/web/pdf_viewer.css";
import "react-pdf-highlighter-plus/style/style.css";

// Configure PDF.js worker - local wrapper that polyfills Promise.withResolvers
// before loading the actual worker (Web Workers don't share the main thread polyfill)
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `/pdf.worker.mjs`;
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
  LayoutGrid,
  List,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
  Pen,
  Eraser,
  Undo2,
} from "lucide-react";
import { Button } from "./ui/button";
import DrawingCanvas from "./DrawingCanvas";
import { type Stroke, type InkAnnotationData } from "@/lib/drawing";

// Annotation modes
type AnnotationMode = "select" | "text" | "area" | "freetext" | "ink";

// Ink drawing sub-tools
type InkTool = "pen" | "highlighter" | "eraser";

// Stroke width presets
const STROKE_WIDTHS = [
  { label: "Fine", value: 2 },
  { label: "Medium", value: 4 },
  { label: "Thick", value: 8 },
];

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
  workId?: string; // Required for annotation persistence (e.g., "W1234567890")
  projectId?: string; // Optional project ID for project-specific annotations
  onLoadSuccess?: () => void;
  initialHighlights?: ExtendedHighlight[];
  onHighlightsChange?: (highlights: ExtendedHighlight[]) => void;
  onPageChange?: (currentPage: number, totalPages: number) => void;
  initialPage?: number;
}

// Generate unique ID for highlights
const generateId = () =>
  `highlight-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

export function AnnotatedPdfViewer({
  pdfUrl,
  workId,
  projectId,
  onLoadSuccess,
  initialHighlights = [],
  onHighlightsChange,
  onPageChange,
  initialPage,
}: AnnotatedPdfViewerProps) {
  // Theme
  const { resolvedTheme } = useTheme();
  const pdfTheme = useMemo(() => ({
    mode: (resolvedTheme === "dark" ? "dark" : "light") as "light" | "dark",
  }), [resolvedTheme]);

  // State
  const [highlights, setHighlights] = useState<ExtendedHighlight[]>(initialHighlights);
  const [isLoadingAnnotations, setIsLoadingAnnotations] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasLoadedFromDb, setHasLoadedFromDb] = useState(false);
  const [mode, setMode] = useState<AnnotationMode>("select");
  const [selectedColor, setSelectedColor] = useState(HIGHLIGHT_COLORS[0]);
  const [showSidebar, setShowSidebar] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [scrolledToHighlightId, setScrolledToHighlightId] = useState<
    string | null
  >(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const hasScrolledToInitialPage = useRef(false);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfScaleValue, setPdfScaleValue] = useState<number | "page-fit">("page-fit");
  const [sidebarTab, setSidebarTab] = useState<"pages" | "outline" | "annotations">("pages");
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [outline, setOutline] = useState<Array<{ title: string; pageNumber: number; level: number }>>([]);
  const [loadingThumbnails, setLoadingThumbnails] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Ink drawing state
  const [inkTool, setInkTool] = useState<InkTool>("pen");
  const [inkColor, setInkColor] = useState("#000000");
  const [inkStrokeWidth, setInkStrokeWidth] = useState(STROKE_WIDTHS[1].value);
  const [inkStrokes, setInkStrokes] = useState<Stroke[]>([]);
  const [hasLoadedInkFromDb, setHasLoadedInkFromDb] = useState(false);
  const inkSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedInkRef = useRef<string>("");

  // Refs
  const highlighterUtilsRef = useRef<PdfHighlighterUtils | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocumentRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedHighlightsRef = useRef<string>("");

  // Load annotations from database on mount
  useEffect(() => {
    if (!workId) return;

    const loadAnnotations = async () => {
      setIsLoadingAnnotations(true);
      try {
        const url = projectId
          ? `/api/works/${workId}/annotations?projectId=${projectId}`
          : `/api/works/${workId}/annotations`;

        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json();
          if (data.annotations && data.annotations.length > 0) {
            // Separate ink annotations from highlight annotations
            const inkAnns: Stroke[] = [];
            const highlightAnns: ExtendedHighlight[] = [];

            for (const ann of data.annotations) {
              if (ann.annotation_type === "ink" && ann.annotation_data?.strokes) {
                inkAnns.push(...ann.annotation_data.strokes);
              } else {
                highlightAnns.push(ann.annotation_data);
              }
            }

            setHighlights(highlightAnns);
            lastSavedHighlightsRef.current = JSON.stringify(highlightAnns);

            if (inkAnns.length > 0) {
              setInkStrokes(inkAnns);
              lastSavedInkRef.current = JSON.stringify(inkAnns);
            }
            setHasLoadedInkFromDb(true);
          }
        }
      } catch (error) {
        console.error("Failed to load annotations:", error);
      } finally {
        setIsLoadingAnnotations(false);
        setHasLoadedFromDb(true);
      }
    };

    loadAnnotations();
  }, [workId, projectId]);

  // Auto-save annotations with debounce
  useEffect(() => {
    if (!workId || !hasLoadedFromDb) return;

    // Check if highlights actually changed
    const currentHighlightsJson = JSON.stringify(highlights);
    if (currentHighlightsJson === lastSavedHighlightsRef.current) return;

    // Clear existing timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Debounce save by 1 second
    saveTimeoutRef.current = setTimeout(async () => {
      setIsSaving(true);
      try {
        // Convert highlights to API format
        const annotations = highlights.map((h) => ({
          annotation_data: h,
          page_number: h.position?.boundingRect?.pageNumber ?? null,
          annotation_type: h.type || "text",
        }));

        const response = await fetch(`/api/works/${workId}/annotations`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            annotations,
            project_id: projectId || null,
          }),
        });

        if (response.ok) {
          lastSavedHighlightsRef.current = currentHighlightsJson;
        } else {
          console.error("Failed to save annotations:", await response.text());
        }
      } catch (error) {
        console.error("Failed to save annotations:", error);
      } finally {
        setIsSaving(false);
      }
    }, 1000);

    // Cleanup timeout on unmount
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [workId, projectId, highlights, hasLoadedFromDb]);

  // Auto-save ink strokes with debounce
  useEffect(() => {
    if (!workId || !hasLoadedInkFromDb) return;

    const currentInkJson = JSON.stringify(inkStrokes);
    if (currentInkJson === lastSavedInkRef.current) return;

    if (inkSaveTimeoutRef.current) {
      clearTimeout(inkSaveTimeoutRef.current);
    }

    inkSaveTimeoutRef.current = setTimeout(async () => {
      setIsSaving(true);
      try {
        // Group strokes by page for storage
        const pageGroups = new Map<number, Stroke[]>();
        for (const stroke of inkStrokes) {
          const existing = pageGroups.get(stroke.pageNumber) || [];
          existing.push(stroke);
          pageGroups.set(stroke.pageNumber, existing);
        }

        const inkAnnotations = Array.from(pageGroups.entries()).map(
          ([pageNum, strokes]) => ({
            annotation_data: {
              type: "ink" as const,
              id: `ink-page-${pageNum}`,
              strokes,
              pageWidth: 0,
              pageHeight: 0,
            } satisfies InkAnnotationData,
            page_number: pageNum,
            annotation_type: "ink",
          }),
        );

        // Save ink alongside existing highlights
        const highlightAnnotations = highlights.map((h) => ({
          annotation_data: h,
          page_number: h.position?.boundingRect?.pageNumber ?? null,
          annotation_type: h.type || "text",
        }));

        const allAnnotations = [...highlightAnnotations, ...inkAnnotations];

        const response = await fetch(`/api/works/${workId}/annotations`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            annotations: allAnnotations,
            project_id: projectId || null,
          }),
        });

        if (response.ok) {
          lastSavedInkRef.current = currentInkJson;
          lastSavedHighlightsRef.current = JSON.stringify(highlights);
        }
      } catch (error) {
        console.error("Failed to save ink annotations:", error);
      } finally {
        setIsSaving(false);
      }
    }, 1000);

    return () => {
      if (inkSaveTimeoutRef.current) {
        clearTimeout(inkSaveTimeoutRef.current);
      }
    };
  }, [workId, projectId, inkStrokes, hasLoadedInkFromDb, highlights]);

  // Undo last ink stroke
  const undoLastStroke = useCallback(() => {
    if (inkStrokes.length === 0) return;
    setInkStrokes(inkStrokes.slice(0, -1));
  }, [inkStrokes]);

  // Update highlights and notify parent
  const updateHighlights = useCallback(
    (newHighlights: ExtendedHighlight[]) => {
      setHighlights(newHighlights);
      onHighlightsChange?.(newHighlights);
    },
    [onHighlightsChange],
  );

  // Add a new highlight
  const addHighlight = useCallback(
    (highlight: NewHighlight) => {
      const newHighlight: ExtendedHighlight = {
        ...highlight,
        id: generateId(),
      };
      updateHighlights([...highlights, newHighlight]);
    },
    [highlights, updateHighlights],
  );

  // Update an existing highlight
  const updateHighlight = useCallback(
    (id: string, updates: Partial<ExtendedHighlight>) => {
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

      const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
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
        highlighterUtilsRef.current?.scrollToHighlight(highlight);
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

  // Scroll to initial page after PDF loads
  useEffect(() => {
    if (
      !hasScrolledToInitialPage.current &&
      initialPage &&
      initialPage > 1 &&
      totalPages > 0 &&
      containerRef.current
    ) {
      const timer = setTimeout(() => {
        goToPage(initialPage);
        hasScrolledToInitialPage.current = true;
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [initialPage, totalPages, goToPage]);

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
      const newScale = currentScale - 0.25;
      return newScale <= 0.25 ? 0.25 : newScale;
    });
  }, []);

  const handleZoomReset = useCallback(() => {
    setPdfScaleValue("page-fit");
  }, []);

  // Fullscreen toggle
  const toggleFullscreen = useCallback(async () => {
    if (!fullscreenContainerRef.current) return;

    try {
      if (!document.fullscreenElement) {
        await fullscreenContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  }, []);

  // Listen for fullscreen changes
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Memoized callbacks for PdfHighlighter to prevent re-renders
  const enableAreaSelection = useCallback(() => mode === "area", [mode]);
  const enableFreetextCreation = useCallback(() => mode === "freetext", [mode]);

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
        items: PdfOutlineNode[],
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

  // Suppress native context menu on touch so our annotation tip shows instead
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    const preventContextMenu = (e: Event) => {
      // Only block on touch-originated events (not right-click on desktop)
      if (e instanceof MouseEvent && e.button === 2) return;
      e.preventDefault();
    };

    container.addEventListener("contextmenu", preventContextMenu);
    return () => container.removeEventListener("contextmenu", preventContextMenu);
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
        onPageChange?.(closestPage, totalPages);
      }
    };

    // Find the scrollable element (might be nested)
    const scrollContainer =
      container.querySelector(".PdfHighlighter") || container;
    scrollContainer.addEventListener("scroll", handleScroll);

    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll);
    };
  }, [totalPages, currentPage, onPageChange]);

  // Group highlights by type for sidebar
  const groupedHighlights = useMemo(() => {
    return {
      text: highlights.filter((h) => h.type === "text"),
      area: highlights.filter((h) => h.type === "area"),
      freetext: highlights.filter((h) => h.type === "freetext"),
    };
  }, [highlights]);

  return (
    <div
      ref={fullscreenContainerRef}
      className={`flex h-full w-full bg-background min-h-0 overflow-hidden ${isFullscreen ? "fixed inset-0 z-50" : ""}`}
    >
      {/* Sidebar - Uses transform for smooth animation without causing layout shifts */}
      <div
        className={`h-full w-72 flex-shrink-0 transition-[margin] duration-300 ease-in-out ${
          showSidebar ? "ml-0" : "-ml-72"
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
            className="h-10 w-10 p-0"
            title={showSidebar ? "Hide sidebar" : "Show sidebar"}
          >
            {showSidebar ? (
              <PanelLeftClose className="h-5 w-5" />
            ) : (
              <PanelLeftOpen className="h-5 w-5" />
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
            <ToolbarButton
              icon={Pen}
              label="Draw"
              active={mode === "ink"}
              onClick={() => setMode(mode === "ink" ? "select" : "ink")}
            />
          </div>

          {/* Ink sub-toolbar (shown when in ink mode) */}
          {mode === "ink" && (
            <>
              <div className="w-px h-6 bg-border" />
              <div className="flex items-center gap-1">
                <Button
                  variant={inkTool === "pen" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setInkTool("pen")}
                  className={`h-8 px-2 ${inkTool === "pen" ? "bg-primary/10 text-primary" : ""}`}
                  title="Pen"
                >
                  <Pen className="h-4 w-4" />
                </Button>
                <Button
                  variant={inkTool === "highlighter" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setInkTool("highlighter")}
                  className={`h-8 px-2 ${inkTool === "highlighter" ? "bg-primary/10 text-primary" : ""}`}
                  title="Highlighter"
                >
                  <Highlighter className="h-4 w-4" />
                </Button>
                <Button
                  variant={inkTool === "eraser" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setInkTool("eraser")}
                  className={`h-8 px-2 ${inkTool === "eraser" ? "bg-primary/10 text-primary" : ""}`}
                  title="Eraser"
                >
                  <Eraser className="h-4 w-4" />
                </Button>
              </div>

              {/* Ink color picker */}
              {inkTool !== "eraser" && (
                <div className="flex items-center gap-1">
                  {["#000000", "#ef4444", "#3b82f6", "#22c55e", "#f59e0b"].map(
                    (c) => (
                      <button
                        key={c}
                        onClick={() => setInkColor(c)}
                        className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                          inkColor === c ? "border-primary scale-110" : "border-transparent"
                        }`}
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ),
                  )}
                </div>
              )}

              {/* Stroke width */}
              <div className="flex items-center gap-0.5">
                {STROKE_WIDTHS.map((sw) => (
                  <Button
                    key={sw.label}
                    variant={inkStrokeWidth === sw.value ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setInkStrokeWidth(sw.value)}
                    className="h-8 px-2"
                    title={sw.label}
                  >
                    <div
                      className="rounded-full bg-current"
                      style={{ width: sw.value + 2, height: sw.value + 2 }}
                    />
                  </Button>
                ))}
              </div>

              {/* Undo */}
              <Button
                variant="ghost"
                size="sm"
                onClick={undoLastStroke}
                disabled={inkStrokes.length === 0}
                className="h-8 px-2"
                title="Undo last stroke"
              >
                <Undo2 className="h-4 w-4" />
              </Button>
            </>
          )}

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
              onClick={handleZoomReset}
              className="h-8 px-2 text-xs min-w-[50px]"
              title="Fit to page"
            >
              {pdfScaleValue === "page-fit" ? "Fit" : `${Math.round(pdfScaleValue * 100)}%`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomOut}
              disabled={typeof pdfScaleValue === "number" && pdfScaleValue <= 0.25}
              className="h-8 w-8 p-0"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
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

          <div className="w-px h-6 bg-border" />

          {/* Fullscreen Button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => toggleFullscreen()}
            className="h-8 w-8 p-0"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* PDF Viewer */}
        <div
          className="flex-1 overflow-hidden relative min-h-0 h-full"
          ref={containerRef}
        >
          {/* Ink Drawing Overlay */}
          {mode === "ink" && containerRef.current && (
            <div
              className="absolute inset-0 z-20"
              style={{ pointerEvents: "auto" }}
            >
              <DrawingCanvas
                width={containerRef.current.clientWidth}
                height={containerRef.current.clientHeight}
                strokes={inkStrokes}
                onStrokesChange={setInkStrokes}
                tool={inkTool}
                color={inkColor}
                strokeWidth={inkStrokeWidth}
                pageNumber={currentPage}
                className="absolute inset-0"
              />
            </div>
          )}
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
            beforeLoad={() => <div />}
            onError={(error: Error) => {
              console.error("PDF load error:", error);
              setPdfError(error?.message || "Unknown error loading PDF");
            }}
          >
            {(pdfDocument) => {
              // Defer state updates to avoid setState during render
              if (pdfDocumentRef.current !== pdfDocument) {
                pdfDocumentRef.current = pdfDocument;
                // Use queueMicrotask to defer state updates outside render cycle
                queueMicrotask(() => {
                  setTotalPages(pdfDocument.numPages);
                  generateThumbnails(pdfDocument);
                  extractOutline(pdfDocument);
                });
              }
              return (
                <PdfHighlighter
                  pdfDocument={pdfDocument}
                  highlights={highlights}
                  pdfScaleValue={pdfScaleValue}
                  theme={pdfTheme}
                  enableAreaSelection={enableAreaSelection}
                  enableFreetextCreation={enableFreetextCreation}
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
                    highlights={highlights}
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
  highlight: ExtendedHighlight;
  onUpdate: (id: string, updates: Partial<ExtendedHighlight>) => void;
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
        {highlight.type === "text" && highlight.content?.text && (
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
  highlights,
}: {
  onUpdate: (id: string, updates: Partial<ExtendedHighlight>) => void;
  onDelete: (id: string) => void;
  scrolledToId: string | null;
  highlights: ExtendedHighlight[];
}) {
  const { highlight: baseHighlight, isScrolledTo } = useHighlightContainerContext();
  // Find the original highlight from our state to get custom properties (style, comment)
  // The library's context strips out custom properties, so we need to look it up
  const highlight = highlights.find(h => h.id === baseHighlight.id) || (baseHighlight as unknown as ExtendedHighlight);

  const isActive = isScrolledTo || highlight.id === scrolledToId;

  // Handler for AreaHighlight onChange - converts LTWHP to ScaledPosition
  const handleAreaChange = (rect: { left: number; top: number; width: number; height: number; pageNumber: number }) => {
    const newBoundingRect = {
      x1: rect.left,
      y1: rect.top,
      x2: rect.left + rect.width,
      y2: rect.top + rect.height,
      width: rect.width,
      height: rect.height,
      pageNumber: rect.pageNumber,
    };
    onUpdate(highlight.id, {
      position: {
        ...highlight.position,
        boundingRect: newBoundingRect,
      },
    });
  };

  const handleTextChange = (text: string) => {
    onUpdate(highlight.id, { content: { ...highlight.content, text } });
  };

  // Use baseHighlight for library component props (expects ViewportHighlight)
  const commonProps = {
    highlight: baseHighlight,
    isScrolledTo: isActive,
  };

  // Create tip for text and area highlights
  // Use baseHighlight.position for Tip (ViewportPosition type)
  const highlightTip: Tip = {
    position: baseHighlight.position,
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
            highlightColor={highlight.style?.background || "rgba(255, 226, 143, 0.4)"}
          />
        </MonitoredHighlightContainer>
      );

    case "area":
      return (
        <MonitoredHighlightContainer highlightTip={highlightTip}>
          <AreaHighlight
            {...commonProps}
            onChange={handleAreaChange}
            highlightColor={highlight.style?.background || "rgba(255, 226, 143, 0.4)"}
          />
        </MonitoredHighlightContainer>
      );

    case "freetext":
      return (
        <FreetextHighlight
          {...commonProps}
          onChange={handleAreaChange}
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
  highlight: ExtendedHighlight;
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
    if (highlight.type === "text" && highlight.content?.text) {
      return (
        highlight.content.text.slice(0, 50) +
        (highlight.content.text.length > 50 ? "..." : "")
      );
    }
    if (highlight.type === "freetext" && highlight.content?.text) {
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
          {hasNote && highlight.type === "text" && highlight.content?.text && (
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
        <span>Page {highlight.position.boundingRect?.pageNumber}</span>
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
