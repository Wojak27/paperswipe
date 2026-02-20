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
  DrawingHighlight,
  MonitoredHighlightContainer,
  useHighlightContainerContext,
  usePdfHighlighterContext,
  PdfHighlighterUtils,
  exportPdf,
  type Highlight,
  type ScaledPosition,
  type Content,
  type Tip,
  type DrawingStroke,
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
import { getWorkCache, setWorkCache } from "@/lib/workCache";
import { DBPaper } from "@/lib/papers";
import type { ProjectContext } from "@/lib/llm/gemini";
import "pdfjs-dist/web/pdf_viewer.css";
import "react-pdf-highlighter-plus/style/style.css";

// Configure PDF.js worker - local wrapper that polyfills Promise.withResolvers
// before loading the actual worker (Web Workers don't share the main thread polyfill)
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `/pdf.worker.mjs`;
}

// Eagerly import pdfjs viewer module so that the async IIFE inside
// react-pdf-highlighter-plus resolves EventBus before PdfHighlighter renders.
// This file is only loaded client-side (via dynamic import with ssr:false).
const pdfViewerReady =
  typeof window !== "undefined"
    ? import("pdfjs-dist/web/pdf_viewer.mjs").then(() => true)
    : Promise.resolve(true);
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
  ChevronDown,
  ChevronUp,
  Sparkles,
  Loader2,
  Lock,
  Copy,
  Check,
  Mic,
  MicOff,
  Volume2,
  Search,
} from "lucide-react";
import Link from "next/link";
import PdfSearchBar from "./PdfSearchBar";
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { useQuotaStore, useAuthStore } from "@/lib/store";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

// Annotation modes
type AnnotationMode = "select" | "text" | "area" | "freetext" | "ink" | "eraser";

// Drawing stroke width presets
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
  projectPapers?: DBPaper[];
  projectName?: string;
  onNoteSaved?: () => void;
}

// Generate unique ID for highlights
const generateId = () =>
  `highlight-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

// Cache key for PDF view state (page + zoom)
const PDF_VIEW_STATE_KEY = 'pdf-view-state';
const VIEW_STATE_TTL = 60 * 60 * 1000; // 1 hour

interface PdfViewState {
  page: number;
  zoom: number | "page-fit" | "page-width";
}

// Global sidebar layout state (persisted across paper switches)
const SIDEBAR_STATE_KEY = "reader:sidebar";

interface SidebarState {
  showSidebar: boolean;
  sidebarTab: "pages" | "outline" | "annotations" | "chat";
  sidebarWidth: number;
}

function getSavedSidebarState(): SidebarState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SIDEBAR_STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function stripMarkdown(text: string): string {
  return text
    .replace(/#{1,6}\s/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`{1,3}[^`]*`{1,3}/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`>]/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AnnotatedPdfViewer({
  pdfUrl,
  workId,
  projectId,
  onLoadSuccess,
  initialHighlights = [],
  onHighlightsChange,
  onPageChange,
  initialPage,
  projectPapers,
  projectName,
  onNoteSaved,
}: AnnotatedPdfViewerProps) {
  // Wait for pdfjs viewer module (EventBus etc.) to be available
  const [viewerReady, setViewerReady] = useState(false);
  useEffect(() => {
    pdfViewerReady.then(() => setViewerReady(true));
  }, []);

  // Theme
  const { resolvedTheme } = useTheme();
  const pdfTheme = useMemo(() => ({
    mode: (resolvedTheme === "dark" ? "dark" : "light") as "light" | "dark",
  }), [resolvedTheme]);

  // Memoize PdfLoader document object to prevent infinite re-fetch loop
  // Without this, the object is recreated on every render, causing PdfLoader to re-fetch
  const pdfDocument = useMemo(() => ({
    url: pdfUrl,
    standardFontDataUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/standard_fonts/`,
    isEvalSupported: false,
  }), [pdfUrl]);

  // State
  const [highlights, setHighlights] = useState<ExtendedHighlight[]>(initialHighlights);
  const [isLoadingAnnotations, setIsLoadingAnnotations] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [hasLoadedFromDb, setHasLoadedFromDb] = useState(false);
  const [mode, setMode] = useState<AnnotationMode>("select");
  const [selectedColor, setSelectedColor] = useState(HIGHLIGHT_COLORS[0]);
  const savedSidebar = useMemo(() => getSavedSidebarState(), []);
  const [showSidebar, setShowSidebar] = useState(savedSidebar?.showSidebar ?? false);
  const [sidebarWidth, setSidebarWidth] = useState(savedSidebar?.sidebarWidth ?? 288);
  const isResizing = useRef(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [scrolledToHighlightId, setScrolledToHighlightId] = useState<
    string | null
  >(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  // Restore saved view state (page + zoom) for this work
  const savedViewState = useMemo(() => {
    if (!workId) return null;
    return getWorkCache<PdfViewState>(workId, PDF_VIEW_STATE_KEY, VIEW_STATE_TTL);
  }, [workId]);

  const [currentPage, setCurrentPage] = useState(savedViewState?.page || initialPage || 1);
  const hasScrolledToInitialPage = useRef(false);
  const [totalPages, setTotalPages] = useState(0);
  const [pdfScaleValue, setPdfScaleValue] = useState<number | "page-fit" | "page-width">(savedViewState?.zoom ?? "page-width");
  const [sidebarTab, setSidebarTab] = useState<"pages" | "outline" | "annotations" | "chat">(savedSidebar?.sidebarTab ?? "outline");
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [outline, setOutline] = useState<Array<{ title: string; pageNumber: number; level: number }>>([]);
  const [loadingThumbnails, setLoadingThumbnails] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Subscription
  const subscriptionTier = useQuotaStore((s) => s.subscriptionTier);
  const isPro = subscriptionTier === 'pro' || subscriptionTier === 'lifetime' || subscriptionTier === 'ultra';
  const isUltra = subscriptionTier === 'ultra';
  const user = useAuthStore((s) => s.user);
  const { showToast } = useToast();

  // Chat state
  const DEFAULT_WELCOME = { role: 'assistant' as const, content: "Hello! I'm your research assistant. I can read this paper and answer your questions. What would you like to know?" };
  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([DEFAULT_WELCOME]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatStatus, setChatStatus] = useState<string | null>(null);
  const [pendingNote, setPendingNote] = useState<{ title: string; content: string } | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const chatSessionLoaded = useRef(false);
  const [pdfText, setPdfText] = useState<string | null>(null);

  // Voice input + TTS state
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
  const [ttsLoading, setTtsLoading] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Load saved chat session on mount (with sessionStorage cache)
  const chatCacheKey = projectId ? `chat:${projectId}` : 'chat';
  useEffect(() => {
    if (chatSessionLoaded.current || !workId || !user || !isPro) return;
    chatSessionLoaded.current = true;

    // Check persistent cache first
    const cached = getWorkCache<Array<{ role: 'user' | 'assistant'; content: string }>>(workId, chatCacheKey);
    if (cached && cached.length > 0) {
      setChatMessages(cached);
      return;
    }

    (async () => {
      try {
        const params = new URLSearchParams({ workId });
        if (projectId) params.set('projectId', projectId);
        const res = await fetch(`/api/chat-sessions?${params}`);
        if (!res.ok) return;
        const { messages } = await res.json();
        if (Array.isArray(messages) && messages.length > 0) {
          setChatMessages(messages);
          setWorkCache(workId, chatCacheKey, messages);
        }
      } catch (e) {
        console.warn('Failed to load chat session:', e);
      }
    })();
  }, [workId, projectId, user, isPro, chatCacheKey]);

  // Detect SpeechRecognition support
  useEffect(() => {
    setSpeechSupported(!!(
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    ));
  }, []);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  // Save chat session after assistant reply completes
  const saveChatSession = useCallback(async (messages: Array<{ role: string; content: string }>) => {
    if (!workId || !user || !isPro) return;
    // Don't save if only the welcome message exists
    if (messages.length <= 1 && messages[0]?.role === 'assistant') return;
    try {
      await fetch('/api/chat-sessions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workId, projectId: projectId || null, messages }),
      });
      // Update cache
      setWorkCache(workId, chatCacheKey, messages);
    } catch (e) {
      console.warn('Failed to save chat session:', e);
    }
  }, [workId, projectId, user, isPro, chatCacheKey]);

  // Annotation section collapse state
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const toggleSection = (key: string) =>
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Drawing state (uses library's built-in drawing mode)
  const [drawingColor, setDrawingColor] = useState("#000000");
  const [drawingStrokeWidth, setDrawingStrokeWidth] = useState(STROKE_WIDTHS[1].value);

  // Refs
  const highlighterUtilsRef = useRef<PdfHighlighterUtils | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocumentRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedHighlightsRef = useRef<string>("");
  const isMountedRef = useRef(true);

  // Refs for saving view state on unmount (must use refs to avoid stale closures)
  const currentPageRef = useRef(currentPage);
  const pdfScaleValueRef = useRef(pdfScaleValue);
  useEffect(() => { currentPageRef.current = currentPage; }, [currentPage]);
  useEffect(() => { pdfScaleValueRef.current = pdfScaleValue; }, [pdfScaleValue]);

  // Track component mount state to cancel async operations on unmount
  // Also save PDF view state (page + zoom) on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (workId) {
        setWorkCache(workId, PDF_VIEW_STATE_KEY, {
          page: currentPageRef.current,
          zoom: pdfScaleValueRef.current,
        });
      }
    };
  }, [workId]);

  // Ctrl+F / Cmd+F to open PDF search, Escape to close
  // Use capture phase so our Escape handler fires before the PDF library's handlers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        setShowSearch(true);
      }
      if (e.key === "Escape" && showSearch) {
        e.stopPropagation();
        setShowSearch(false);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showSearch]);

  // Persist sidebar layout state (global, not per-work)
  useEffect(() => {
    try {
      sessionStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify({
        showSidebar, sidebarTab, sidebarWidth,
      } satisfies SidebarState));
    } catch { /* ignore */ }
  }, [showSidebar, sidebarTab, sidebarWidth]);

  // Sidebar resize via drag handle
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const onMouseMove = (ev: MouseEvent) => {
      const newWidth = Math.min(Math.max(startWidth + (ev.clientX - startX), 200), 600);
      setSidebarWidth(newWidth);
    };
    const onMouseUp = () => {
      isResizing.current = false;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, [sidebarWidth]);

  // Cache key includes projectId so project-scoped annotations stay separate
  const annotationsCacheKey = projectId ? `annotations:${projectId}` : 'annotations';

  // Load annotations from cache first, then database on mount
  useEffect(() => {
    if (!workId) return;

    const loadAnnotations = async () => {
      setIsLoadingAnnotations(true);

      // Check persistent cache first
      const cached = getWorkCache<ExtendedHighlight[]>(workId, annotationsCacheKey);
      if (cached) {
        setHighlights(cached);
        lastSavedHighlightsRef.current = JSON.stringify(cached);
        setIsLoadingAnnotations(false);
        setHasLoadedFromDb(true);
        return;
      }

      try {
        const url = projectId
          ? `/api/works/${workId}/annotations?projectId=${projectId}`
          : `/api/works/${workId}/annotations`;

        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json();
          if (data.annotations && data.annotations.length > 0) {
            const highlightAnns: ExtendedHighlight[] = [];

            for (const ann of data.annotations) {
              // Skip legacy ink annotations (replaced by library drawing highlights)
              if (ann.annotation_type === "ink") continue;
              highlightAnns.push(ann.annotation_data);
            }

            setHighlights(highlightAnns);
            lastSavedHighlightsRef.current = JSON.stringify(highlightAnns);
            // Cache the loaded annotations
            setWorkCache(workId, annotationsCacheKey, highlightAnns);
          } else {
            // Cache empty result too so we don't re-fetch
            setWorkCache(workId, annotationsCacheKey, []);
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
  }, [workId, projectId, annotationsCacheKey]);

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
          // Update cache with saved annotations
          setWorkCache(workId, annotationsCacheKey, highlights);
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

  // Handle drawing completion from library's built-in drawing mode
  const handleDrawingComplete = useCallback(
    (dataUrl: string, position: ScaledPosition, strokes: DrawingStroke[]) => {
      const newHighlight: ExtendedHighlight = {
        id: generateId(),
        type: "drawing",
        position,
        content: { image: dataUrl, strokes },
      };
      setHighlights((prev) => {
        const next = [...prev, newHighlight];
        onHighlightsChange?.(next);
        return next;
      });
    },
    [onHighlightsChange],
  );

  const handleDrawingCancel = useCallback(() => {
    setMode("select");
  }, []);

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
    (pageNumber: number, instant = false) => {
      if (pageNumber < 1 || pageNumber > totalPages) return;
      setCurrentPage(pageNumber);

      // Scroll to the page in the PDF viewer
      if (containerRef.current) {
        const pageElement = containerRef.current.querySelector(
          `[data-page-number="${pageNumber}"], .page[data-page-number="${pageNumber}"]`,
        ) as HTMLElement;
        if (pageElement) {
          pageElement.scrollIntoView({ behavior: instant ? "instant" : "smooth", block: "start" });
        }
      }
    },
    [totalPages],
  );

  // Temporarily highlight text on a page (used by chatbot page links)
  // If contextText is provided, highlights matching text spans; otherwise highlights the whole page.
  const flashPageHighlight = useCallback(
    (pageNumber: number, contextText?: string) => {
      if (!containerRef.current) return;
      // Small delay so scroll completes first
      setTimeout(() => {
        const pageElement = containerRef.current?.querySelector(
          `[data-page-number="${pageNumber}"], .page[data-page-number="${pageNumber}"]`,
        ) as HTMLElement;
        if (!pageElement) return;

        const textLayer = pageElement.querySelector('.textLayer') as HTMLElement;

        // Try to highlight specific text spans if we have context
        if (textLayer && contextText) {
          // Extract meaningful keywords from the context (skip short/common words)
          const keywords = contextText
            .toLowerCase()
            .replace(/page\s*\d+/g, '')
            .replace(/[^a-z0-9\s-]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length > 3);

          if (keywords.length > 0) {
            const spans = textLayer.querySelectorAll('span');
            const matchedSpans: HTMLElement[] = [];

            spans.forEach((span) => {
              const spanText = (span.textContent || '').toLowerCase();
              if (spanText.length < 2) return;
              // Check if any keyword appears in this span
              const hits = keywords.filter((kw) => spanText.includes(kw));
              if (hits.length >= 1) {
                matchedSpans.push(span as HTMLElement);
              }
            });

            if (matchedSpans.length > 0) {
              // Highlight matched spans
              matchedSpans.forEach((span) => {
                const prev = span.style.cssText;
                span.style.cssText += ';background:rgba(59,130,246,0.25);border-radius:2px;transition:background 2.4s ease-out;';
                // After hold duration, fade background to transparent
                setTimeout(() => {
                  span.style.background = 'transparent';
                  // After fade completes, restore original styles
                  setTimeout(() => {
                    span.style.cssText = prev;
                  }, 2400);
                }, 7200);
              });

              // Scroll to the first matched span
              matchedSpans[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
              return;
            }
          }
        }

        // Fallback: highlight the whole page
        const overlay = document.createElement('div');
        overlay.style.cssText =
          'position:absolute;inset:0;background:rgba(59,130,246,0.15);border:2px solid rgba(59,130,246,0.5);border-radius:4px;pointer-events:none;z-index:10;transition:opacity 2.4s ease-out;';
        const pos = getComputedStyle(pageElement).position;
        if (pos === 'static') pageElement.style.position = 'relative';
        pageElement.appendChild(overlay);
        setTimeout(() => {
          overlay.style.opacity = '0';
          setTimeout(() => {
            overlay.remove();
            if (pos === 'static') pageElement.style.position = '';
          }, 2400);
        }, 4800);
      }, 400);
    },
    [],
  );

  // Scroll to saved/initial page after PDF loads (instant, no animation)
  const restorePage = savedViewState?.page || initialPage;
  useEffect(() => {
    if (
      !hasScrolledToInitialPage.current &&
      restorePage &&
      restorePage > 1 &&
      totalPages > 0 &&
      containerRef.current
    ) {
      const timer = setTimeout(() => {
        goToPage(restorePage, true);
        hasScrolledToInitialPage.current = true;
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [restorePage, totalPages, goToPage]);

  // Zoom handlers
  const handleZoomIn = useCallback(() => {
    setPdfScaleValue((prev) => {
      const currentScale = typeof prev === "string" ? 1 : prev;
      return Math.min(currentScale + 0.25, 3);
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setPdfScaleValue((prev) => {
      const currentScale = typeof prev === "string" ? 1 : prev;
      const newScale = currentScale - 0.25;
      return newScale <= 0.25 ? 0.25 : newScale;
    });
  }, []);

  // Toggle between Cover (page-width) and Fit (page-fit)
  const handleZoomReset = useCallback(() => {
    setPdfScaleValue((prev) =>
      prev === "page-width" ? "page-fit" : "page-width"
    );
  }, []);

  // Fullscreen toggle
  const toggleFullscreen = useCallback(async () => {
    if (!fullscreenContainerRef.current) return;

    // If drawing mode is active, temporarily exit so the library's canvas
    // is destroyed before the viewport resizes, then re-enter after so it
    // recreates with the correct dimensions.
    const wasDrawing = mode === "ink";
    if (wasDrawing) setMode("select");

    try {
      if (!document.fullscreenElement) {
        await fullscreenContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }

    if (wasDrawing) {
      // Wait for the resize to settle before re-enabling drawing
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setMode("ink"));
      });
    }
  }, [mode]);

  // Listen for fullscreen changes — force PDF re-layout and highlight
  // repositioning for the new container size.
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      // Reset to page-width (Cover) so the PDF fills the new viewport.
      setPdfScaleValue("page-width");

      // The library's highlight layer only re-renders when the
      // `highlights` prop reference changes or `textlayerrendered`
      // fires.  After fullscreen the container resizes but neither
      // trigger is guaranteed, so we force a new array reference
      // once pdf.js has finished re-laying out pages.
      setTimeout(() => {
        setHighlights((prev) => [...prev]);
      }, 400);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  // Pinch-to-zoom and Ctrl+wheel zoom on the PDF container
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let lastPinchDist = 0;

    const getDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const clampScale = (v: number) => Math.min(3, Math.max(0.25, Math.round(v * 100) / 100));

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        lastPinchDist = getDistance(e.touches[0], e.touches[1]);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || lastPinchDist === 0) return;
      e.preventDefault(); // prevent native browser zoom
      const dist = getDistance(e.touches[0], e.touches[1]);
      const ratio = dist / lastPinchDist;
      lastPinchDist = dist;
      setPdfScaleValue((prev) => {
        const current = typeof prev === "string" ? 1 : prev;
        return clampScale(current * ratio);
      });
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault(); // prevent native browser zoom
      const delta = -e.deltaY * 0.01;
      setPdfScaleValue((prev) => {
        const current = typeof prev === "string" ? 1 : prev;
        return clampScale(current + delta);
      });
    };

    const handleTouchEnd = () => {
      lastPinchDist = 0;
    };

    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("wheel", handleWheel);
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
        // Check if component is still mounted before each page operation
        if (!isMountedRef.current) return;

        let page;
        try {
          page = await pdfDoc.getPage(i);
        } catch (e: any) {
          // PDF document was destroyed (transport destroyed)
          if (e?.message?.includes('destroyed') || !isMountedRef.current) return;
          throw e;
        }
        if (!isMountedRef.current) return;

        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) continue;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        try {
          await page.render({
            canvasContext: context,
            viewport,
          }).promise;
        } catch (e: any) {
          // Rendering was cancelled or transport destroyed
          if (e?.name === 'RenderingCancelledException' || e?.message?.includes('destroyed') || !isMountedRef.current) return;
          throw e;
        }

        if (!isMountedRef.current) return;
        thumbs.push(canvas.toDataURL("image/jpeg", 0.7));
      }
      if (isMountedRef.current) {
        setThumbnails(thumbs);
      }
    } catch (error) {
      // Ignore errors if component unmounted (transport destroyed)
      if (!isMountedRef.current) return;
      console.error("Error generating thumbnails:", error);
    } finally {
      if (isMountedRef.current) {
        setLoadingThumbnails(false);
      }
    }
  }, [loadingThumbnails, thumbnails.length]);

  // Extract outline from PDF document
  const extractOutline = useCallback(async (pdfDoc: pdfjsLib.PDFDocumentProxy) => {
    try {
      if (!isMountedRef.current) return;

      const pdfOutline = await pdfDoc.getOutline();
      if (!isMountedRef.current) return;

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
          if (!isMountedRef.current) return result;

          let pageNumber = 1;

          if (item.dest) {
            try {
              const dest = typeof item.dest === "string"
                ? await pdfDoc.getDestination(item.dest)
                : item.dest;

              if (!isMountedRef.current) return result;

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
      if (isMountedRef.current) {
        setOutline(flatOutline);
      }
    } catch (error) {
      // Ignore errors if component unmounted (transport destroyed)
      if (!isMountedRef.current) return;
      console.error("Error extracting outline:", error);
      setOutline([]);
    }
  }, []);

  // Extract full text from PDF for Chat context
  const extractFullText = useCallback(async (pdfDoc: pdfjsLib.PDFDocumentProxy) => {
    if (pdfText) return; // Already extracted

    const cacheKey = workId ? `pdf_text_cache_${workId}` : null;

    // Check cache first
    if (cacheKey) {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setPdfText(cached);
          return;
        }
      } catch (e) {
        console.error("Error reading PDF text from cache", e);
      }
    }

    try {
      let fullText = "";
      // Limit to first 50 pages (increased from 20)
      const maxPages = Math.min(pdfDoc.numPages, 50);

      for (let i = 1; i <= maxPages; i++) {
        // Check if component is still mounted before each page operation
        if (!isMountedRef.current) return;

        let page;
        try {
          page = await pdfDoc.getPage(i);
        } catch (e: any) {
          // PDF document was destroyed (transport destroyed)
          if (e?.message?.includes('destroyed') || !isMountedRef.current) return;
          throw e;
        }
        if (!isMountedRef.current) return;

        let textContent;
        try {
          textContent = await page.getTextContent();
        } catch (e: any) {
          // PDF document was destroyed
          if (e?.message?.includes('destroyed') || e?.message?.includes('terminated') || !isMountedRef.current) return;
          throw e;
        }
        if (!isMountedRef.current) return;

        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(" ");
        fullText += `[Page ${i}]\n${pageText}\n\n`;
      }

      if (!isMountedRef.current) return;
      setPdfText(fullText);

      // Save to cache
      if (cacheKey && fullText) {
        try {
          localStorage.setItem(cacheKey, fullText);
        } catch (e) {
          console.error("Error saving PDF text to cache (likely quota exceeded)", e);
        }
      }
    } catch (error) {
      // Ignore errors if component unmounted (transport destroyed)
      if (!isMountedRef.current) return;
      console.error("Error extracting text for chat:", error);
    }
  }, [pdfText, workId]);

  // Handle chat submission
  const handleChatSubmit = useCallback(async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const userMessage = (overrideText || chatInput).trim();
    if (!userMessage || isChatLoading) return;
    setChatInput("");
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsChatLoading(true);
    setChatStatus(null);

    try {
      // Build compact project context for cross-paper awareness
      let projectContext: ProjectContext | undefined;
      if (projectId && projectPapers && projectPapers.length > 0) {
        projectContext = {
          projectName: projectName || "Untitled Project",
          papers: projectPapers.map(p => {
            const authors = (p.authorships || [])
              .slice(0, 3)
              .map(a => a?.author?.display_name)
              .filter(Boolean)
              .join(", ");
            const hasMore = (p.authorships?.length || 0) > 3;
            return {
              title: p.title || p.display_name || "",
              authors: authors + (hasMore ? " et al." : ""),
              abstract: (p.abstract || "").slice(0, 200) + ((p.abstract?.length || 0) > 200 ? "..." : ""),
              topics: (p.topics || []).slice(0, 3).map(t => t.display_name),
              isCurrent: p.id === workId || p.id?.endsWith(workId || "__none__"),
            };
          }),
        };
      }

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...chatMessages, { role: 'user', content: userMessage }],
          pdfText: pdfText,
          projectContext,
          projectId: projectId || undefined,
        })
      });

      if (!response.ok) {
        let errorMessage = 'Failed to get response';
        try {
           const errorData = await response.json();
           errorMessage = errorData.error || errorMessage;
        } catch (e) {
           errorMessage = `Server Error (${response.status})`;
        }
        throw new Error(errorMessage);
      }

      if (!response.body) throw new Error('No response body');

      // Create a placeholder message for the assistant
      setChatMessages(prev => [...prev, { role: 'assistant', content: '' }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let streamedResponse = "";
      const STATUS_PREFIX = "<<STATUS:";
      const STATUS_SUFFIX = ">>";

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunkValue = decoder.decode(value, { stream: true });
        streamedResponse += chunkValue;

        // Extract and display status messages, keep only real content
        let displayContent = streamedResponse;
        const statusRegex = /<<STATUS:(.*?)>>/g;
        let lastStatus: string | null = null;
        let match;
        while ((match = statusRegex.exec(streamedResponse)) !== null) {
          lastStatus = match[1];
        }
        if (lastStatus) {
          setChatStatus(lastStatus);
        }
        // Strip all status messages from the displayed content
        displayContent = displayContent.replace(/<<STATUS:.*?>>/g, "");

        // Extract pending note data if present
        const pendingNoteMatch = displayContent.match(/<<PENDING_NOTE:(.*?)>>/);
        if (pendingNoteMatch) {
          try {
            const noteData = JSON.parse(pendingNoteMatch[1]);
            setPendingNote(noteData);
          } catch {}
        }
        displayContent = displayContent.replace(/<<PENDING_NOTE:.*?>>/g, "").trim();

        // Update the last message with content (sans status messages)
        if (displayContent) {
          setChatMessages(prev => {
            const newHistory = [...prev];
            newHistory[newHistory.length - 1] = {
              role: 'assistant',
              content: displayContent
            };
            return newHistory;
          });
        }
      }
      setChatStatus(null);

      // Auto-save chat session after stream completes
      setChatMessages(prev => {
        saveChatSession(prev);
        return prev;
      });

    } catch (error) {
      console.error("Chat error:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      setChatMessages(prev => [...prev, { role: 'assistant', content: `Error: ${errorMessage}. Please check your configuration.` }]);
    } finally {
      setIsChatLoading(false);
      setChatStatus(null);
    }
  }, [chatInput, chatMessages, isChatLoading, pdfText, saveChatSession, projectId, projectPapers, projectName, workId]);

  // Save note confirmation handlers
  const handleConfirmSaveNote = useCallback(async () => {
    if (!pendingNote || !projectId) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: pendingNote.title, content: pendingNote.content }),
      });
      if (res.ok) {
        showToast({ message: 'Note saved to project', type: 'success' });
        onNoteSaved?.();
      } else {
        const data = await res.json().catch(() => ({}));
        showToast({ message: data.error || 'Failed to save note', type: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to save note', type: 'error' });
    } finally {
      setSavingNote(false);
      setPendingNote(null);
    }
  }, [pendingNote, projectId, showToast, onNoteSaved]);

  const handleDismissNote = useCallback(() => {
    setPendingNote(null);
  }, []);

  // Voice input: toggle microphone
  const handleMicToggle = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setIsListening(false);
      handleChatSubmit(undefined, transcript);
    };

    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  }, [isListening, handleChatSubmit]);

  // TTS: play/stop assistant message
  const handleTtsPlay = useCallback(async (messageIndex: number, text: string) => {
    if (playingMessageIndex === messageIndex) {
      audioRef.current?.pause();
      audioRef.current = null;
      setPlayingMessageIndex(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingMessageIndex(null);
    }

    const plainText = stripMarkdown(text);
    if (!plainText) return;

    setTtsLoading(messageIndex);

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: plainText }),
      });

      if (!response.ok) throw new Error('TTS failed');

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      audio.onended = () => {
        setPlayingMessageIndex(null);
        URL.revokeObjectURL(url);
        audioRef.current = null;
      };

      audio.onerror = () => {
        setPlayingMessageIndex(null);
        URL.revokeObjectURL(url);
        audioRef.current = null;
      };

      audioRef.current = audio;
      setPlayingMessageIndex(messageIndex);
      setTtsLoading(null);
      await audio.play();
    } catch (error) {
      console.error('TTS error:', error);
      setTtsLoading(null);
      setPlayingMessageIndex(null);
    }
  }, [playingMessageIndex]);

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
        className="h-full flex-shrink-0 overflow-hidden transition-[margin] duration-300 ease-in-out"
        style={{ width: sidebarWidth, marginLeft: showSidebar ? 0 : -sidebarWidth }}
      >
        <div className="h-full border-r border-border bg-background flex flex-col overflow-hidden">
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
                {isUltra && (
                <button
                  onClick={() => {
                    setSidebarTab("chat");
                    setCollapsedSections({ text: true, area: true, freetext: true });
                  }}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
                    sidebarTab === "chat"
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted text-muted-foreground"
                  }`}
                  title="AI Chat"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Chat
                </button>
                )}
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

          {/* Sidebar Content — chat tab manages its own scroll, others use overflow-y-auto */}
          <div className={`flex-1 min-h-0 ${sidebarTab === "chat" ? "flex flex-col overflow-hidden" : "overflow-y-auto"}`}>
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

            {/* Chat Tab - ultra only */}
            {sidebarTab === "chat" && isUltra && (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
                  {chatMessages.map((msg, i) => (
                    <div
                      key={i}
                      className={`flex flex-col gap-1 ${
                        msg.role === "user" ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`rounded-lg p-2 text-xs max-w-[90%] overflow-hidden ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground whitespace-pre-wrap"
                            : "text-foreground"
                        }`}
                      >
                         {msg.role === "user" ? (
                           msg.content
                         ) : (
                           <div className="prose prose-xs dark:prose-invert max-w-none break-words">
                             <ReactMarkdown
                               remarkPlugins={[remarkGfm, remarkMath]}
                               rehypePlugins={[rehypeKatex]}
                               components={{
                                 p: ({children}) => <p className="mb-2 last:mb-0">{children}</p>,
                                 ul: ({children}) => <ul className="list-disc pl-4 mb-2">{children}</ul>,
                                 ol: ({children}) => <ol className="list-decimal pl-4 mb-2">{children}</ol>,
                                 li: ({children}) => <li className="mb-0.5">{children}</li>,
                                 pre: ({children}: any) => (
                                    <pre className="bg-zinc-900 dark:bg-zinc-950 text-zinc-100 rounded-md p-3 my-2 overflow-x-auto text-[11px] leading-relaxed">
                                      {children}
                                    </pre>
                                 ),
                                 code: ({className, children, ...props}: any) => {
                                    // Fenced code blocks get a language-* className from ReactMarkdown
                                    const isBlock = className?.startsWith("language-");
                                    if (isBlock) {
                                      return (
                                        <code className={`${className || ""} font-mono`} {...props}>
                                          {children}
                                        </code>
                                      );
                                    }
                                    // Inline code
                                    return (
                                      <code className="bg-black/10 dark:bg-white/10 rounded px-1 py-0.5 font-mono" {...props}>
                                        {children}
                                      </code>
                                    );
                                 },
                                 a: ({href, children, ...props}: any) => {
                                    const pageMatch = href?.match(/^#page-(\d+)$/);
                                    if (pageMatch) {
                                      const pageNum = parseInt(pageMatch[1], 10);
                                      return (
                                        <button
                                          onClick={(e) => {
                                            e.preventDefault();
                                            goToPage(pageNum);
                                            const paragraph = (e.currentTarget as HTMLElement).closest('p, li, div.prose');
                                            const contextText = paragraph?.textContent || '';
                                            flashPageHighlight(pageNum, contextText);
                                          }}
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-muted-foreground text-[10px] font-medium transition-colors cursor-pointer border-none"
                                          title={`Go to page ${pageNum}`}
                                        >
                                          <FileText className="h-2.5 w-2.5" />
                                          {children}
                                        </button>
                                      );
                                    }
                                    return (
                                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline" {...props}>
                                        {children}
                                      </a>
                                    );
                                 }
                               }}
                             >
                               {msg.content}
                             </ReactMarkdown>
                           </div>
                         )}
                      </div>
                      {msg.role === 'assistant' && msg.content && (
                        <button
                          onClick={() => handleTtsPlay(i, msg.content)}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          title={playingMessageIndex === i ? "Stop" : "Listen"}
                        >
                          {ttsLoading === i ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Volume2 className={`h-3 w-3 ${playingMessageIndex === i ? 'animate-pulse' : ''}`} />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                  {isChatLoading && (!chatMessages.length || chatMessages[chatMessages.length - 1].role !== 'assistant' || !chatMessages[chatMessages.length - 1].content) && (
                    <div className="flex items-start gap-2 text-xs p-2">
                       <div className="flex items-center gap-1.5 text-primary">
                         <Loader2 className="h-3 w-3 animate-spin" />
                         <span className="font-medium">{chatStatus || "Analyzing your question..."}</span>
                       </div>
                    </div>
                  )}
                  <div ref={el => el?.scrollIntoView()} />
                </div>

                {/* Note save confirmation card */}
                {pendingNote && (
                  <div className="mx-2 mb-2 rounded-lg border border-primary/30 bg-primary/5 overflow-hidden">
                    <div className="flex items-center justify-between px-3 pt-3 pb-1">
                      <span className="text-xs font-semibold text-primary">Save note to project?</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0"
                        onClick={handleDismissNote}
                        disabled={savingNote}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="px-3 pb-2">
                      <p className="text-xs font-medium mb-2">{pendingNote.title}</p>
                      <div className="max-h-48 overflow-y-auto rounded border border-border bg-background p-2">
                        <div className="prose prose-sm dark:prose-invert max-w-none text-[11px] leading-relaxed [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_h1]:text-xs [&_h2]:text-xs [&_h3]:text-[11px]">
                          <ReactMarkdown>{pendingNote.content}</ReactMarkdown>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 px-3 pb-3">
                      <Button
                        size="sm"
                        className="h-7 text-xs flex-1"
                        onClick={handleConfirmSaveNote}
                        disabled={savingNote}
                      >
                        {savingNote ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Check className="h-3 w-3 mr-1" />}
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={handleDismissNote}
                        disabled={savingNote}
                      >
                        Dismiss
                      </Button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleChatSubmit}
                  className="p-2 border-t border-border bg-background"
                >
                  <div className="flex gap-2">
                    <input
                      className="flex-1 min-w-0 h-8 rounded-md border border-input bg-background px-3 py-1 text-xs ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder={pdfText ? "Ask a question..." : "Reading PDF..."}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={isChatLoading || !pdfText}
                    />
                    {speechSupported && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={`h-8 w-8 p-0 flex-shrink-0 ${isListening ? 'text-red-500 animate-pulse' : ''}`}
                        onClick={handleMicToggle}
                        disabled={isChatLoading || !pdfText}
                        title={isListening ? "Stop listening" : "Voice input"}
                      >
                        {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </Button>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      className="h-8 px-3"
                      disabled={isChatLoading || !pdfText || !chatInput.trim()}
                    >
                      <Sparkles className="h-4 w-4" />
                    </Button>
                  </div>
                </form>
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
                        <button
                          onClick={() => toggleSection("text")}
                          className="w-full text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1 hover:text-foreground transition-colors"
                        >
                          {collapsedSections.text ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          <Highlighter className="h-3 w-3" />
                          Text Highlights ({groupedHighlights.text.length})
                        </button>
                        {!collapsedSections.text && (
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
                        )}
                      </div>
                    )}

                    {/* Area Highlights */}
                    {groupedHighlights.area.length > 0 && (
                      <div>
                        <button
                          onClick={() => toggleSection("area")}
                          className="w-full text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1 hover:text-foreground transition-colors"
                        >
                          {collapsedSections.area ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          <Square className="h-3 w-3" />
                          Area Highlights ({groupedHighlights.area.length})
                        </button>
                        {!collapsedSections.area && (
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
                        )}
                      </div>
                    )}

                    {/* Freetext Notes */}
                    {groupedHighlights.freetext.length > 0 && (
                      <div>
                        <button
                          onClick={() => toggleSection("freetext")}
                          className="w-full text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1 hover:text-foreground transition-colors"
                        >
                          {collapsedSections.freetext ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          <StickyNote className="h-3 w-3" />
                          Notes ({groupedHighlights.freetext.length})
                        </button>
                        {!collapsedSections.freetext && (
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
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Export Button - hidden on Chat tab */}
          {sidebarTab !== "chat" && (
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
          )}
        </div>
      </div>

      {/* Resize handle */}
      {showSidebar && (
        <div
          onMouseDown={handleResizeStart}
          className="h-full w-1.5 flex-shrink-0 cursor-col-resize bg-transparent hover:bg-primary/20 active:bg-primary/30 transition-colors"
        />
      )}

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
            {/* Draw dropdown */}
            <DropdownMenu onOpenChange={(open) => {
              if (open && mode !== "ink" && mode !== "eraser") {
                setMode("ink");
              }
            }}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant={mode === "ink" || mode === "eraser" ? "secondary" : "ghost"}
                  size="sm"
                  className={`h-8 gap-1 ${mode === "ink" || mode === "eraser" ? "bg-primary/10 text-primary" : ""}`}
                  title="Draw"
                >
                  <Pen className="h-4 w-4" />
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 p-2">
                {/* Pen / Eraser toggle */}
                <div className="flex gap-1 mb-2">
                  <Button
                    variant={mode === "ink" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setMode(mode === "ink" ? "select" : "ink")}
                    className={`flex-1 h-8 gap-1.5 ${mode === "ink" ? "bg-primary/10 text-primary" : ""}`}
                  >
                    <Pen className="h-3.5 w-3.5" />
                    <span className="text-xs">Pen</span>
                  </Button>
                  <Button
                    variant={mode === "eraser" ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setMode(mode === "eraser" ? "select" : "eraser")}
                    className={`flex-1 h-8 gap-1.5 ${mode === "eraser" ? "bg-primary/10 text-primary" : ""}`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span className="text-xs">Eraser</span>
                  </Button>
                </div>

                <DropdownMenuSeparator />

                {/* Color picker */}
                <DropdownMenuLabel className="text-xs text-muted-foreground py-1">Color</DropdownMenuLabel>
                <div className="flex items-center gap-1.5 px-1 pb-2">
                  {["#000000", "#ef4444", "#3b82f6", "#22c55e", "#f59e0b"].map(
                    (c) => (
                      <button
                        key={c}
                        onClick={() => setDrawingColor(c)}
                        className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${
                          drawingColor === c ? "border-primary scale-110" : "border-muted"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ),
                  )}
                </div>

                <DropdownMenuSeparator />

                {/* Stroke width */}
                <DropdownMenuLabel className="text-xs text-muted-foreground py-1">Brush size</DropdownMenuLabel>
                <div className="flex items-center gap-1 px-1 pb-1">
                  {STROKE_WIDTHS.map((sw) => (
                    <Button
                      key={sw.label}
                      variant={drawingStrokeWidth === sw.value ? "secondary" : "ghost"}
                      size="sm"
                      onClick={() => setDrawingStrokeWidth(sw.value)}
                      className="h-8 flex-1"
                      title={sw.label}
                    >
                      <div
                        className="rounded-full bg-current"
                        style={{ width: sw.value + 2, height: sw.value + 2 }}
                      />
                    </Button>
                  ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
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

          {/* Zoom Controls - Right aligned (frozen during drawing) */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSearch((s) => !s)}
              className={`h-8 w-8 p-0 ${showSearch ? "bg-accent" : ""}`}
              title="Search in PDF (Ctrl+F)"
            >
              <Search className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomReset}
              disabled={mode === "ink"}
              className="h-8 px-2 text-xs min-w-[50px]"
              title={mode === "ink" ? "Zoom disabled while drawing" : "Toggle Cover / Fit"}
            >
              {pdfScaleValue === "page-width" ? "Cover" : pdfScaleValue === "page-fit" ? "Fit" : `${Math.round(pdfScaleValue * 100)}%`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomOut}
              disabled={mode === "ink" || (typeof pdfScaleValue === "number" && pdfScaleValue <= 0.25)}
              className="h-8 w-8 p-0"
              title={mode === "ink" ? "Zoom disabled while drawing" : "Zoom out"}
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleZoomIn}
              disabled={mode === "ink" || (typeof pdfScaleValue === "number" && pdfScaleValue >= 3)}
              className="h-8 w-8 p-0"
              title={mode === "ink" ? "Zoom disabled while drawing" : "Zoom in"}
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
          {showSearch && (
            <PdfSearchBar
              pdfDocument={pdfDocumentRef.current}
              viewerContainer={containerRef.current}
              onClose={() => setShowSearch(false)}
            />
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

          {!viewerReady ? <div /> : <PdfLoader
            document={pdfDocument}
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
                  extractFullText(pdfDocument);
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
                  enableDrawingMode={mode === "ink"}
                  onDrawingComplete={handleDrawingComplete}
                  onDrawingCancel={handleDrawingCancel}
                  drawingStrokeColor={drawingColor}
                  drawingStrokeWidth={drawingStrokeWidth}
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
                    eraserMode={mode === "eraser"}
                    drawingMode={mode === "ink" || mode === "eraser"}
                  />
                </PdfHighlighter>
              );
            }}
          </PdfLoader>}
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
  const [copied, setCopied] = useState(false);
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

  const handleCopy = () => {
    const text = selectionRef.current?.content?.text;
    if (text) {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => {
        removeGhostHighlight();
        setTip(null);
      }, 800);
    }
  };

  // Support Ctrl+C / Cmd+C to copy selected text
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "c" && selectionRef.current?.content?.text) {
        navigator.clipboard.writeText(selectionRef.current.content.text);
        removeGhostHighlight();
        setTip(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [removeGhostHighlight, setTip]);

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
      {/* Copy text button */}
      {selectionRef.current?.type === "text" && selectionRef.current.content.text && (
        <button
          onClick={handleCopy}
          className={`h-7 px-3 text-xs rounded transition-colors flex items-center gap-1 ${
            copied
              ? "bg-green-500/10 text-green-600"
              : "hover:bg-muted"
          }`}
          title="Copy text (Ctrl+C)"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      )}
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
  eraserMode = false,
  drawingMode = false,
}: {
  onUpdate: (id: string, updates: Partial<ExtendedHighlight>) => void;
  onDelete: (id: string) => void;
  scrolledToId: string | null;
  highlights: ExtendedHighlight[];
  eraserMode?: boolean;
  drawingMode?: boolean;
}) {
  const { highlight: baseHighlight, viewportToScaled, isScrolledTo } = useHighlightContainerContext();
  // Find the original highlight from our state to get custom properties (style, comment)
  // The library's context strips out custom properties, so we need to look it up
  const highlight = highlights.find(h => h.id === baseHighlight.id) || (baseHighlight as unknown as ExtendedHighlight);

  const isActive = isScrolledTo || highlight.id === scrolledToId;

  // Handler for AreaHighlight / DrawingHighlight onChange — use the library's
  // viewportToScaled so the page viewport dimensions are used as the reference
  // frame instead of the rect's own width/height.
  const handleAreaChange = (rect: { left: number; top: number; width: number; height: number; pageNumber: number }) => {
    const newBoundingRect = viewportToScaled(rect);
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

    case "drawing":
      return (
        <MonitoredHighlightContainer highlightTip={drawingMode ? undefined : highlightTip}>
          <DrawingHighlight
            {...commonProps}
            onChange={drawingMode ? handleAreaChange : undefined}
            onDelete={drawingMode ? () => onDelete(highlight.id) : undefined}
            style={{
              ...(eraserMode ? { cursor: "pointer", outline: "2px dashed rgba(239,68,68,0.5)" } : {}),
              ...(!drawingMode ? { pointerEvents: "none" as const } : {}),
            }}
            onEditStart={eraserMode ? () => onDelete(highlight.id) : undefined}
          />
        </MonitoredHighlightContainer>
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
