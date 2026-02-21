"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Search, ChevronUp, ChevronDown, X } from "lucide-react";
import { Button } from '@/components/ui/button';
import type { PDFDocumentProxy } from "pdfjs-dist";

/**
 * Scroll an element into view within its nearest scrollable ancestor only.
 * Unlike Element.scrollIntoView(), this does NOT propagate to outer containers
 * or the document body, which prevents the sticky layout from shifting.
 */
function scrollWithinContainer(
  element: HTMLElement,
  block: "start" | "center" = "start",
  behavior: ScrollBehavior = "smooth",
) {
  let scrollParent: HTMLElement | null = element.parentElement;
  while (scrollParent) {
    const { overflowY } = getComputedStyle(scrollParent);
    if (overflowY === "auto" || overflowY === "scroll") break;
    scrollParent = scrollParent.parentElement;
  }
  if (!scrollParent) return;

  const elRect = element.getBoundingClientRect();
  const containerRect = scrollParent.getBoundingClientRect();
  const offset = elRect.top - containerRect.top + scrollParent.scrollTop;

  const targetTop =
    block === "center"
      ? offset - containerRect.height / 2 + elRect.height / 2
      : offset;

  scrollParent.scrollTo({ top: targetTop, behavior });
}

interface SearchMatch {
  pageIndex: number;
  /** Character offset within the page's concatenated text (from getTextContent) */
  charOffset: number;
  length: number;
}

interface PdfSearchBarProps {
  pdfDocument: PDFDocumentProxy | null;
  viewerContainer: HTMLElement | null;
  onClose: () => void;
}

/**
 * Build a search index from the DOM text layer spans on a specific page element.
 * Returns the concatenated text and per-span character boundaries.
 */
function getPageSpanIndex(pageEl: Element) {
  const textLayer = pageEl.querySelector(".textLayer");
  if (!textLayer) return null;

  // Get only direct-child spans (not nested highlight/annotation spans)
  const spans: HTMLElement[] = [];
  for (const child of textLayer.children) {
    if (child.tagName === "SPAN") {
      spans.push(child as HTMLElement);
    }
  }

  let fullText = "";
  const spanOffsets: number[] = [];
  const spanLengths: number[] = [];

  for (const span of spans) {
    const text = span.textContent || "";
    spanOffsets.push(fullText.length);
    spanLengths.push(text.length);
    fullText += text;
  }

  return { spans, fullText, spanOffsets, spanLengths };
}

export default function PdfSearchBar({
  pdfDocument,
  viewerContainer,
  onClose,
}: PdfSearchBarProps) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(-1);
  const [isExtracting, setIsExtracting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // Per-page text extracted via pdf.js API (for searching non-rendered pages)
  const pageTextsRef = useRef<string[]>([]);
  const extractedRef = useRef(false);

  // Auto-focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Extract text from all pages via pdf.js API (lazy, once)
  const extractText = useCallback(async (): Promise<string[]> => {
    if (extractedRef.current) return pageTextsRef.current;
    if (!pdfDocument) return [];

    setIsExtracting(true);
    const texts: string[] = [];

    for (let i = 1; i <= pdfDocument.numPages; i++) {
      try {
        const page = await pdfDocument.getPage(i);
        const content = await page.getTextContent();
        let fullText = "";
        for (const item of content.items) {
          if ("str" in item) {
            fullText += (item as { str: string }).str;
          }
        }
        texts.push(fullText);
      } catch {
        texts.push("");
      }
    }

    pageTextsRef.current = texts;
    extractedRef.current = true;
    setIsExtracting(false);
    return texts;
  }, [pdfDocument]);

  // Perform search across all pages
  const performSearch = useCallback(
    async (searchQuery: string) => {
      if (!searchQuery.trim()) {
        setMatches([]);
        setCurrentMatchIndex(-1);
        clearHighlights();
        return;
      }

      const texts = await extractText();
      const lowerQuery = searchQuery.toLowerCase();
      const found: SearchMatch[] = [];

      for (let pageIndex = 0; pageIndex < texts.length; pageIndex++) {
        const lowerText = texts[pageIndex].toLowerCase();
        let pos = 0;
        while ((pos = lowerText.indexOf(lowerQuery, pos)) !== -1) {
          found.push({ pageIndex, charOffset: pos, length: lowerQuery.length });
          pos += 1;
        }
      }

      setMatches(found);
      if (found.length > 0) {
        setCurrentMatchIndex(0);
        navigateToMatch(found, 0);
      } else {
        setCurrentMatchIndex(-1);
        clearHighlights();
      }
    },
    [extractText],
  );

  // Debounced search on query change
  useEffect(() => {
    const timer = setTimeout(() => {
      performSearch(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, performSearch]);

  // Clear all highlights from the DOM
  const clearHighlights = useCallback(() => {
    if (!viewerContainer) return;
    const highlighted = viewerContainer.querySelectorAll(
      "[data-search-highlight]",
    );
    highlighted.forEach((el) => {
      el.removeAttribute("data-search-highlight");
      el.removeAttribute("data-search-current");
    });
  }, [viewerContainer]);

  // Clear highlights when unmounting
  useEffect(() => {
    return () => {
      clearHighlights();
    };
  }, [clearHighlights]);

  /**
   * Highlight matches on all rendered pages using the actual DOM text layer spans.
   * This avoids any mismatch between pdf.js text content items and DOM spans.
   */
  const applyHighlights = useCallback(
    (searchQuery: string, currentIdx: number, allMatches: SearchMatch[]) => {
      if (!viewerContainer || !searchQuery.trim()) return;

      clearHighlights();

      const lowerQuery = searchQuery.toLowerCase();
      const pages = viewerContainer.querySelectorAll(".page");

      // Group matches by page for quick lookup
      const matchesByPage = new Map<number, { matchIndices: number[] }>();
      for (let i = 0; i < allMatches.length; i++) {
        const m = allMatches[i];
        if (!matchesByPage.has(m.pageIndex)) {
          matchesByPage.set(m.pageIndex, { matchIndices: [] });
        }
        matchesByPage.get(m.pageIndex)!.matchIndices.push(i);
      }

      // For each page that has matches AND is rendered, highlight in the DOM
      for (const [pageIndex, { matchIndices }] of matchesByPage) {
        const pageEl = pages[pageIndex];
        if (!pageEl) continue;

        const spanIndex = getPageSpanIndex(pageEl);
        if (!spanIndex) continue;

        const { spans, fullText, spanOffsets, spanLengths } = spanIndex;
        const lowerFullText = fullText.toLowerCase();

        // Find all occurrences of the query in this page's DOM text
        const domMatches: { start: number; end: number }[] = [];
        let pos = 0;
        while ((pos = lowerFullText.indexOf(lowerQuery, pos)) !== -1) {
          domMatches.push({ start: pos, end: pos + lowerQuery.length });
          pos += 1;
        }

        // For each DOM match, find which spans overlap and highlight them
        for (let dmIdx = 0; dmIdx < domMatches.length; dmIdx++) {
          const { start: matchStart, end: matchEnd } = domMatches[dmIdx];

          // Determine if this is the "current" match — map dmIdx back to global match index
          const globalMatchIdx = dmIdx < matchIndices.length ? matchIndices[dmIdx] : -1;
          const isCurrent = globalMatchIdx === currentIdx;

          for (let s = 0; s < spans.length; s++) {
            const spanStart = spanOffsets[s];
            const spanEnd = spanStart + spanLengths[s];

            if (spanStart < matchEnd && spanEnd > matchStart && spanLengths[s] > 0) {
              spans[s].setAttribute("data-search-highlight", "true");
              if (isCurrent) {
                spans[s].setAttribute("data-search-current", "true");
              }
            }
          }
        }
      }
    },
    [viewerContainer, clearHighlights],
  );

  // Navigate to a specific match
  const navigateToMatch = useCallback(
    (allMatches: SearchMatch[], idx: number) => {
      if (idx < 0 || idx >= allMatches.length || !viewerContainer) return;

      const match = allMatches[idx];

      // Scroll the target page into view
      const pages = viewerContainer.querySelectorAll(".page");
      const targetPage = pages[match.pageIndex] as HTMLElement;
      if (targetPage) {
        scrollWithinContainer(targetPage, "start", "instant");
      }

      // Apply highlights after a brief delay for page text layer rendering
      setTimeout(() => {
        applyHighlights(query, idx, allMatches);

        // Scroll the current match span into view
        const currentSpan = viewerContainer.querySelector(
          '[data-search-current="true"]',
        );
        if (currentSpan) {
          scrollWithinContainer(currentSpan as HTMLElement, "center", "smooth");
        }
      }, 150);
    },
    [viewerContainer, applyHighlights, query],
  );

  const goToNext = useCallback(() => {
    if (matches.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % matches.length;
    setCurrentMatchIndex(nextIdx);
    navigateToMatch(matches, nextIdx);
  }, [matches, currentMatchIndex, navigateToMatch]);

  const goToPrev = useCallback(() => {
    if (matches.length === 0) return;
    const prevIdx =
      (currentMatchIndex - 1 + matches.length) % matches.length;
    setCurrentMatchIndex(prevIdx);
    navigateToMatch(matches, prevIdx);
  }, [matches, currentMatchIndex, navigateToMatch]);

  // Keyboard shortcuts within the search bar (Escape is handled by the parent via window listener)
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      if (e.shiftKey) {
        goToPrev();
      } else {
        goToNext();
      }
    }
  };

  return (
    <div
      ref={barRef}
      className="absolute top-2 right-2 z-30 flex items-center gap-1 bg-background border border-border rounded-lg shadow-lg px-2 py-1.5"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <Search className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Search in PDF..."
        className="w-40 h-7 px-1.5 text-xs bg-transparent border-none outline-none placeholder:text-muted-foreground"
      />
      {query && (
        <span className="text-xs text-muted-foreground whitespace-nowrap min-w-[60px] text-center">
          {isExtracting
            ? "..."
            : matches.length > 0
              ? `${currentMatchIndex + 1} of ${matches.length}`
              : "No results"}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        onClick={goToPrev}
        disabled={matches.length === 0}
        className="h-7 w-7 p-0"
        title="Previous match (Shift+Enter)"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={goToNext}
        disabled={matches.length === 0}
        className="h-7 w-7 p-0"
        title="Next match (Enter)"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={onClose}
        className="h-7 w-7 p-0"
        title="Close (Escape)"
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
