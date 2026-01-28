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
  Palette,
  X,
  FileText,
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
  // Pending highlight type for the tip popup
  type PendingHighlight = {
    position: ScaledPosition;
    content: Content;
    type: "text" | "area";
    removeGhostHighlight?: () => void;
    // Screen position for positioning the popup near the selection
    tipPosition?: { top: number; left: number };
    showNoteInput?: boolean;
  } | null;

  // State
  const [highlights, setHighlights] = useState<Highlight[]>(initialHighlights);
  const [mode, setMode] = useState<AnnotationMode>("select");
  const [selectedColor, setSelectedColor] = useState(HIGHLIGHT_COLORS[0]);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [scrolledToHighlightId, setScrolledToHighlightId] = useState<
    string | null
  >(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [pendingHighlight, setPendingHighlight] =
    useState<PendingHighlight>(null);
  const [noteText, setNoteText] = useState("");

  // Refs
  const highlighterUtilsRef = useRef<PdfHighlighterUtils | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedColorRef = useRef(selectedColor);

  // Keep ref in sync with state
  useEffect(() => {
    selectedColorRef.current = selectedColor;
  }, [selectedColor]);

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

  // Handle text selection completion - show tip popup
  const handleSelection = useCallback(
    (selection: {
      content: Content;
      position: ScaledPosition;
      makeGhostHighlight?: () => void;
      removeGhostHighlight?: () => void;
    }) => {
      selection.makeGhostHighlight?.();

      // Calculate tip position based on the selection's bounding rect
      const boundingRect = selection.position.boundingRect;
      let tipPosition = { top: 100, left: 200 };

      if (boundingRect) {
        // Position above the selection, centered horizontally
        tipPosition = {
          top: boundingRect.y1 - 10,
          left: boundingRect.x1 + (boundingRect.x2 - boundingRect.x1) / 2,
        };
      }

      setPendingHighlight({
        position: selection.position,
        content: selection.content,
        type: "text",
        removeGhostHighlight: selection.removeGhostHighlight,
        tipPosition,
        showNoteInput: mode !== "select", // Auto-show note input if in highlight mode
      });
      setNoteText("");
    },
    [mode],
  );

  // Handle area selection completion - show tip popup
  const handleAreaSelection = useCallback(
    (selection: {
      position: ScaledPosition;
      content?: Content;
      makeGhostHighlight?: () => void;
      removeGhostHighlight?: () => void;
    }) => {
      selection.makeGhostHighlight?.();

      setPendingHighlight({
        position: selection.position,
        content: selection.content || { image: "" },
        type: "area",
        removeGhostHighlight: selection.removeGhostHighlight,
      });
      setNoteText("");
    },
    [],
  );

  // Quick highlight without note
  const quickHighlight = useCallback(() => {
    if (!pendingHighlight) return;

    // Use ref to get the most current color value
    const currentColor = selectedColorRef.current;

    const newHighlight: NewHighlight = {
      position: pendingHighlight.position,
      content: pendingHighlight.content,
      type: pendingHighlight.type,
      style: {
        background: currentColor.bg,
      },
      comment: { text: "", emoji: "" },
    };

    addHighlight(newHighlight);
    pendingHighlight.removeGhostHighlight?.();
    setPendingHighlight(null);
  }, [pendingHighlight, addHighlight]);

  // Show note input for pending highlight
  const showNoteInput = useCallback(() => {
    if (!pendingHighlight) return;
    setPendingHighlight({
      ...pendingHighlight,
      showNoteInput: true,
    });
  }, [pendingHighlight]);

  // Confirm the pending highlight with optional note
  const confirmHighlight = useCallback(() => {
    if (!pendingHighlight) return;

    // Use ref to get the most current color value
    const currentColor = selectedColorRef.current;

    const newHighlight: NewHighlight = {
      position: pendingHighlight.position,
      content: pendingHighlight.content,
      type: pendingHighlight.type,
      style: {
        background: currentColor.bg,
      },
      comment: { text: noteText, emoji: "" },
    };

    addHighlight(newHighlight);
    pendingHighlight.removeGhostHighlight?.();
    setPendingHighlight(null);
    setNoteText("");
  }, [pendingHighlight, noteText, addHighlight]);

  // Cancel the pending highlight
  const cancelHighlight = useCallback(() => {
    if (pendingHighlight) {
      pendingHighlight.removeGhostHighlight?.();
    }
    setPendingHighlight(null);
    setNoteText("");
  }, [pendingHighlight]);

  // Handle escape key to cancel pending highlight
  useEffect(() => {
    if (!pendingHighlight) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancelHighlight();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [pendingHighlight, cancelHighlight]);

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
    <div className="relative h-full w-full bg-background min-h-0 overflow-hidden">
      {/* Sidebar - Overlay */}
      {showSidebar && (
        <div className="absolute top-0 left-0 h-full w-72 border-r border-border bg-background/95 backdrop-blur-sm flex flex-col overflow-hidden z-20 shadow-lg">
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
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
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
      <div className="h-full w-full flex flex-col overflow-hidden min-h-0">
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
                <div className="flex gap-1">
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

          {/* Backdrop to prevent clicks from dismissing selection */}
          {pendingHighlight && (
            <div
              className="absolute inset-0 z-20"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onMouseUp={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
            />
          )}

          {/* Selection Tip Popup */}
          {pendingHighlight && !pendingHighlight.showNoteInput && (
            <div
              className="absolute z-30 bg-popover border border-border rounded-lg shadow-xl p-2 flex items-center gap-2"
              style={{
                top: pendingHighlight.tipPosition?.top ?? 100,
                left: pendingHighlight.tipPosition?.left ?? 200,
                transform: "translate(-50%, -100%)",
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
            >
              {/* Color options */}
              <div className="flex gap-1">
                {HIGHLIGHT_COLORS.map((color) => (
                  <button
                    key={color.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      setSelectedColor(color);
                    }}
                    className={`w-5 h-5 rounded border-2 ${
                      selectedColor.name === color.name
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
                onClick={quickHighlight}
                className="h-7 px-3 text-xs rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1"
                title="Quick highlight"
              >
                <Highlighter className="h-3 w-3" />
                Highlight
              </button>
              {/* Add note button */}
              <button
                onClick={showNoteInput}
                className="h-7 px-3 text-xs rounded hover:bg-muted transition-colors flex items-center gap-1"
                title="Add note"
              >
                <StickyNote className="h-3 w-3" />
                Note
              </button>
              {/* Cancel button */}
              <button
                onClick={cancelHighlight}
                className="h-7 w-7 flex items-center justify-center rounded hover:bg-muted transition-colors text-muted-foreground"
                title="Cancel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Note Input Popup */}
          {pendingHighlight && pendingHighlight.showNoteInput && (
            <div
              className="absolute z-30 bg-popover border border-border rounded-lg shadow-xl p-3 w-72"
              style={{
                top: pendingHighlight.tipPosition?.top ?? 100,
                left: pendingHighlight.tipPosition?.left ?? 200,
                transform: "translate(-50%, -100%)",
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => e.stopPropagation()}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">
                    {pendingHighlight.type === "text"
                      ? "Add Highlight"
                      : "Add Area Selection"}
                  </span>
                  <button
                    onClick={cancelHighlight}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {pendingHighlight.type === "text" &&
                  pendingHighlight.content.text && (
                    <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded max-h-16 overflow-y-auto">
                      "{pendingHighlight.content.text.slice(0, 100)}
                      {pendingHighlight.content.text.length > 100 ? "..." : ""}"
                    </div>
                  )}

                <textarea
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add a note..."
                  className="w-full h-20 text-sm p-2 border border-border rounded bg-background resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                />

                <div className="flex items-center justify-between">
                  <div className="flex gap-1">
                    {HIGHLIGHT_COLORS.map((color) => (
                      <button
                        key={color.name}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setSelectedColor(color);
                        }}
                        className={`w-5 h-5 rounded border-2 ${
                          selectedColor.name === color.name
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
                      onClick={cancelHighlight}
                      className="h-7 px-3 text-xs rounded hover:bg-muted transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={confirmHighlight}
                      className="h-7 px-3 text-xs rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </div>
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
                  onSelection={handleSelection}
                  onAreaSelection={handleAreaSelection}
                  onFreetextClick={handleFreetextClick}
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
