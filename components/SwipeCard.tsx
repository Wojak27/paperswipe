"use client";

import { useState, useEffect, useRef } from "react";
import { timeAgo } from "@/lib/time";
import { ArxivPaper } from "@/lib/arxiv";
import { usePDFCache } from "@/lib/pdfCache";
import * as pdfjsLib from "pdfjs-dist";
import { Maximize2, ChevronLeft, ChevronRight, X } from "lucide-react";

// Set up PDF.js worker (v3 syntax)
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface SwipeCardProps {
  paper: ArxivPaper;
  onDetail: () => void;
  fontScale?: number;
  loadPdf?: boolean; // If false, skip PDF loading (for background cards)
  onScrollLockChange?: (locked: boolean) => void; // Callback when scroll lock state changes
}

export default function SwipeCard({
  paper,
  onDetail,
  loadPdf = true,
  fontScale = 1,
  onScrollLockChange,
}: SwipeCardProps) {
  // Helper functions for scaling
  const fs = (remSize: number) => `${remSize * fontScale}rem`;
  const sp = (pxSize: number) => `${pxSize * fontScale}px`;

  const [expanded, setExpanded] = useState(false);
  const [pdfExpanded, setPdfExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pdfCache = usePDFCache();
  const [cacheReady, setCacheReady] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const pdfLoadingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null); // Desktop canvas
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile preview canvas
  const expandedCanvasRef = useRef<HTMLCanvasElement>(null); // Expanded PDF canvas
  const pdfDocRef = useRef<any>(null);

  // Sync cache ready state without triggering re-renders from pdfCache object changes
  useEffect(() => {
    if (pdfCache.isReady && !cacheReady) {
      setCacheReady(true);
    }
  }, [pdfCache.isReady, cacheReady]);

  // Notify parent when scroll lock should be enabled/disabled (mobile only)
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      // lg breakpoint
      onScrollLockChange?.(expanded);
    }
  }, [expanded, onScrollLockChange]);

  // Reset pagination when paper changes
  useEffect(() => {
    setCurrentPage(1);
    setTotalPages(1);
    pdfDocRef.current = null;
    setPdfError(false);

    // Check if we have cached data to avoid showing loading state
    const checkCache = async () => {
      if (cacheReady) {
        const hasCachedData = await pdfCache.hasCache(paper.id);
        const shouldLoad = !hasCachedData;
        // Only update if state actually changes
        if (pdfLoadingRef.current !== shouldLoad) {
          pdfLoadingRef.current = shouldLoad;
          setPdfLoading(shouldLoad);
        }
      } else {
        // Only update if not already loading
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
      }
    };
    checkCache();
  }, [paper.id, cacheReady]);

  // Render PDF page to canvas
  useEffect(() => {
    let cancelled = false;

    const renderPDF = async (
      targetCanvas: HTMLCanvasElement | null,
      pageNum: number
    ) => {
      if (!targetCanvas) return;

      const context = targetCanvas.getContext("2d");
      if (!context) return;

      // Skip PDF loading if loadPdf is false (background cards)
      if (!loadPdf) {
        if (pdfLoadingRef.current) {
          pdfLoadingRef.current = false;
          setPdfLoading(false);
        }
        return;
      }

      // Wait for cache to be ready
      if (!cacheReady) {
        return;
      }

      try {
        // Only update loading state if not already loading
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
        setPdfError(false);

        // Load PDF - use getOrFetch to prevent duplicate requests
        let pdf = pdfDocRef.current;
        if (!pdf) {
          // Get or fetch the PDF blob (automatically handles caching and deduplication)
          const blob = await pdfCache.getOrFetch(paper.id, async () => {
            const pdfUrl = `/api/pdf-proxy?paperId=${paper.id}`;
            const response = await fetch(pdfUrl);

            if (!response.ok) {
              throw new Error(`Failed to fetch PDF: ${response.status}`);
            }

            return await response.blob();
          });

          const pdfData = await blob.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: pdfData });
          pdf = await loadingTask.promise;
          pdfDocRef.current = pdf;
          setTotalPages(pdf.numPages);
        }

        if (cancelled) return;

        // Get requested page
        const page = await pdf.getPage(pageNum);

        // Set canvas size for rendering with higher quality
        const scale = 1.5; // Higher scale for better quality
        const viewport = page.getViewport({ scale });

        targetCanvas.height = viewport.height;
        targetCanvas.width = viewport.width;

        // Render PDF page to canvas
        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        if (!cancelled && pdfLoadingRef.current) {
          pdfLoadingRef.current = false;
          setPdfLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Error rendering PDF:", error);
          setPdfError(true);
          if (pdfLoadingRef.current) {
            pdfLoadingRef.current = false;
            setPdfLoading(false);
          }
        }
      }
    };

    // Render to desktop canvas
    if (canvasRef.current) {
      renderPDF(canvasRef.current, currentPage);
    }

    // Render to mobile preview canvas
    if (mobileCanvasRef.current) {
      renderPDF(mobileCanvasRef.current, currentPage);
    }

    return () => {
      cancelled = true;
    };
  }, [paper.id, cacheReady, currentPage, loadPdf, pdfExpanded]);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    }
  };

  const authorsDisplay =
    paper.authors.slice(0, 3).join(", ") +
    (paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : "");

  // Check if paper is "NEW" (published within last year)
  const isNew = () => {
    const publishedDate = new Date(paper.published_at);
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    return publishedDate > oneYearAgo;
  };

  // Pagination handlers
  const handlePrevPage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  // Open full-screen PDF modal
  const handleExpandPDF = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPdfExpanded((p) => !p);
  };

  return (
    <>
      <div
        className="w-full h-full bg-card border border-border shadow-xl overflow-hidden cursor-pointer transition-all duration-300"
        onClick={handleCardClick}
        style={{
          borderRadius: sp(16),
        }}
      >
        {/* Title First */}
        <h2
          className="font-bold leading-tight  sticky p-2 lg:hidden"
          style={{ fontSize: fs(1.25), marginBottom: sp(12) }}
        >
          {paper.title}
        </h2>
        {/* Mobile Layout - Vertical Stack with Scroll Container */}
        <div
          className="flex flex-col lg:hidden overflow-y-auto h-full transition-all duration-300"
          style={{
            WebkitOverflowScrolling: "touch",
          }}
        >
          {/* Content section with padding */}
          <div style={{ padding: sp(16), position: "relative" }}>
            {/* One-line metadata row */}
            <div
              className="flex items-center flex-wrap text-muted-foreground"
              style={{
                gap: sp(8),
                marginBottom: sp(12),
                fontSize: fs(0.8),
                lineHeight: 1.4,
              }}
            >
              {isNew() && (
                <span className="bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded font-medium">
                  NEW
                </span>
              )}
              <span>{paper.categories[0]}</span>
              <span>•</span>
              <span>{totalPages}p</span>
              <span>•</span>
              <span>{timeAgo(paper.published_at)}</span>
            </div>

            {/* Topic tags */}
            {/* <div
              className="flex flex-wrap"
              style={{ gap: sp(8), marginBottom: sp(16) }}
            >
              {paper.categories.slice(0, 5).map((cat) => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(3)} ${sp(10)}`, fontSize: fs(0.7) }}
                >
                  {cat}
                </span>
              ))}
            </div> */}

            {/* TL;DR Block - TODO */}
            {/* <div style={{ marginBottom: sp(16) }}>
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1"
                style={{ fontSize: fs(0.8), marginBottom: sp(8) }}
              >
                <span>💡</span> TL;DR
              </h3>
              <p
                className="text-muted-foreground italic"
                style={{ fontSize: fs(0.875), lineHeight: 1.5 }}
              >
                TODO: Summary placeholder
              </p>
            </div> */}

            {/* Abstract with Show More */}
            <div style={{ marginBottom: sp(16) }}>
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1"
                style={{ fontSize: fs(1), marginBottom: sp(8) }}
              >
                Abstract
              </h3>
              <div
                style={{
                  maxHeight: expanded ? "none" : sp(120),
                  overflow: "hidden",
                }}
              >
                <p
                  className={`text-foreground leading-relaxed whitespace-pre-wrap ${
                    !expanded ? "line-clamp-5" : ""
                  }`}
                  style={{ fontSize: fs(1.1), lineHeight: 1.5 }}
                >
                  {paper.abstract}
                </p>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((p) => !p);
                }}
                className="text-primary hover:underline mt-2 font-semibold"
                style={{ fontSize: fs(0.875) }}
              >
                {!expanded ? "Read full abstract ▼" : "Collapse Abstract "}
              </button>
            </div>

            {/* PDF Preview - Full Width */}
            {!pdfError && (
              <div
                className="bg-muted relative w-full overflow-hidden border border-border"
                style={{
                  height: !pdfExpanded ? "auto" : sp(400),
                  marginBottom: sp(12),
                  marginLeft: sp(-16),
                  marginRight: sp(-16),
                  width: `calc(100% + ${sp(32)})`,
                }}
              >
                {pdfLoading && (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 animate-pulse min-h-[300px]">
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
                      <div className="w-10 h-10 border-4 border-slate-300 border-t-indigo-600 rounded-full animate-spin"></div>
                      <p
                        className="text-slate-600 text-center font-medium"
                        style={{ fontSize: fs(0.875) }}
                      >
                        Loading preview...
                      </p>
                    </div>
                    {/* Skeleton pattern */}
                    <div className="absolute inset-0 p-6 flex flex-col gap-2 opacity-20">
                      <div className="h-3 bg-slate-300 rounded w-3/4"></div>
                      <div className="h-3 bg-slate-300 rounded w-full"></div>
                      <div className="h-3 bg-slate-300 rounded w-5/6"></div>
                      <div className="h-3 bg-slate-300 rounded w-full"></div>
                      <div className="h-3 bg-slate-300 rounded w-2/3"></div>
                    </div>
                  </div>
                )}
                <canvas
                  ref={mobileCanvasRef}
                  className={`${pdfLoading ? "hidden" : "block animate-fadeIn"}`}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />

                {/* Expand Button - Top Right */}
                <button
                  onClick={handleExpandPDF}
                  className="absolute top-2 right-2 flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                >
                  <Maximize2 className="h-4 w-4 text-gray-900" />
                </button>

                {/* Pagination Controls - Mobile */}
                {totalPages > 1 && !pdfLoading && (
                  <>
                    {/* Previous Page Button */}
                    {currentPage > 1 && (
                      <button
                        onClick={handlePrevPage}
                        className="absolute left-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                      >
                        <ChevronLeft className="h-4 w-4 text-gray-900" />
                      </button>
                    )}

                    {/* Next Page Button */}
                    {currentPage < totalPages && (
                      <button
                        onClick={handleNextPage}
                        className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                      >
                        <ChevronRight className="h-4 w-4 text-gray-900" />
                      </button>
                    )}

                    {/* Page Counter */}
                    <div className="absolute bottom-1 left-1/2 -translate-x-1/2">
                      <div className="bg-white/90 backdrop-blur-sm rounded-full px-2 py-0.5 shadow-lg">
                        <span className="text-xs font-medium text-gray-900">
                          {currentPage} / {totalPages}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Authors */}
            <p
              className="text-muted-foreground line-clamp-1"
              style={{ fontSize: fs(0.8), marginBottom: sp(12) }}
            >
              <span className="font-medium">👤 Authors:</span> {authorsDisplay}
            </p>
          </div>
        </div>

        {/* Desktop Layout - Metadata-first with side thumbnail */}
        <div className="hidden lg:flex h-full overflow-hidden">
          {/* Left Side - PDF Preview with Pagination */}
          <div
            className="flex-shrink-0 flex flex-col lg:h-full lg:aspect-[3/4] hover:bg-muted/50 transition-colors rounded-lg"
            style={{ marginRight: sp(24) }}
          >
            {!pdfError && (
              <div
                className="relative rounded-lg overflow-hidden border border-border flex-1"
                style={{
                  minHeight: sp(400),
                  marginBottom: sp(0),
                }}
              >
                {pdfLoading && (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 animate-pulse">
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4">
                      <div className="w-12 h-12 border-4 border-slate-300 border-t-indigo-600 rounded-full animate-spin"></div>
                      <p
                        className="text-slate-600 text-center font-medium"
                        style={{ fontSize: fs(0.875) }}
                      >
                        Loading paper preview...
                      </p>
                    </div>
                    {/* Skeleton lines */}
                    <div className="absolute inset-0 p-8 flex flex-col gap-3 opacity-20">
                      <div className="h-4 bg-slate-300 rounded w-3/4"></div>
                      <div className="h-4 bg-slate-300 rounded w-full"></div>
                      <div className="h-4 bg-slate-300 rounded w-5/6"></div>
                      <div className="h-4 bg-slate-300 rounded w-full"></div>
                      <div className="h-4 bg-slate-300 rounded w-2/3"></div>
                    </div>
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  className={`${pdfLoading ? "hidden" : "block animate-fadeIn"}`}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                  }}
                />

                {/* Expand Button - Top Right */}
                <button
                  onClick={handleExpandPDF}
                  className="absolute top-2 right-2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                >
                  <Maximize2 className="h-4 w-4 text-gray-900" />
                </button>

                {/* Pagination Controls - Desktop */}
                {totalPages > 1 && !pdfLoading && (
                  <>
                    {/* Previous Page Button */}
                    {currentPage > 1 && (
                      <button
                        onClick={handlePrevPage}
                        className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                      >
                        <ChevronLeft className="h-4 w-4 text-gray-900" />
                      </button>
                    )}

                    {/* Next Page Button */}
                    {currentPage < totalPages && (
                      <button
                        onClick={handleNextPage}
                        className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                      >
                        <ChevronRight className="h-4 w-4 text-gray-900" />
                      </button>
                    )}

                    {/* Page Counter */}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                      <div className="bg-white/90 backdrop-blur-sm rounded-full px-2 py-1 shadow-lg">
                        <span className="text-xs font-medium text-gray-900">
                          {currentPage} / {totalPages}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Side - Metadata Content */}
          <div className="flex-1 overflow-y-auto flex flex-col hover:bg-muted/30 transition-colors rounded-lg p-2">
            {/* Title First */}
            <h2
              className="font-bold leading-tight  pt-4"
              style={{ marginBottom: sp(12) }}
            >
              {paper.title}
            </h2>

            {/* One-line metadata row */}
            <div
              className="flex items-center flex-wrap text-muted-foreground"
              style={{
                gap: sp(8),
                marginBottom: sp(16),
                lineHeight: 1.4,
              }}
            >
              {isNew() && (
                <span className="bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded font-medium">
                  NEW
                </span>
              )}
              <span>{paper.categories[0]}</span>
              <span>•</span>
              <span>{totalPages}p</span>
              <span>•</span>
              <span>{timeAgo(paper.published_at)}</span>
            </div>

            {/* Abstract with Show More */}
            <div
              className={`transition-all flex-1 duration-300 flex flex-col ${""}`}
              style={{
                marginBottom: sp(16),
                padding: 0,
                backgroundColor: expanded ? "var(--background)" : "transparent",
                borderRadius: 0,
              }}
            >
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1"
                style={{ marginBottom: sp(8) }}
              >
                Abstract
              </h3>
              <div
                style={{
                  maxHeight: expanded ? "none" : "none",
                  overflow: "hidden",
                }}
              >
                <p
                  className={` text-foreground leading-relaxed whitespace-pre-wrap ${""}`}
                  style={{ fontSize: fs(1.15) }}
                >
                  {paper.abstract}
                </p>
              </div>
              {!expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(true);
                  }}
                  className="text-primary hover:underline mt-2 font-semibold"
                  style={{ fontSize: fs(0.875) }}
                >
                  Read full abstract ▼
                </button>
              )}
              {expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(false);
                  }}
                  className="flex items-center gap-1 mt-3 px-4 py-2 rounded-lg bg-muted hover:bg-muted/80 transition-colors font-semibold"
                  style={{ fontSize: fs(0.875) }}
                >
                  <X className="h-4 w-4" />
                  Close Reading Mode
                </button>
              )}
            </div>

            {/* Authors */}
            <p
              className="text-muted-foreground"
              style={{ fontSize: fs(0.875), marginBottom: sp(12) }}
            >
              <span className="font-medium">👤 Authors:</span> {authorsDisplay}
            </p>
            {/* Topic tags */}
            <div
              className="flex flex-wrap"
              style={{ gap: sp(8), marginBottom: sp(16) }}
            >
              {paper.categories.slice(0, 6).map((cat) => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(3)} ${sp(10)}`, fontSize: fs(0.75) }}
                >
                  {cat}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
