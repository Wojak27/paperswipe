'use client';

import { useState, useEffect, useRef } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';
import { usePDFCache } from '@/lib/pdfCache';
import * as pdfjsLib from 'pdfjs-dist';
import { Maximize2, ChevronLeft, ChevronRight, X } from 'lucide-react';

// Set up PDF.js worker (v3 syntax)
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface SwipeCardProps {
  paper: ArxivPaper;
  onDetail: () => void;
  fontScale?: number;
  loadPdf?: boolean; // If false, skip PDF loading (for background cards)
  onScrollLockChange?: (locked: boolean) => void; // Callback when scroll lock state changes
}

export default function SwipeCard({ paper, onDetail, loadPdf = true, fontScale=1, onScrollLockChange }: SwipeCardProps) {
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
    if (typeof window !== 'undefined' && window.innerWidth < 1024) { // lg breakpoint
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

    const renderPDF = async (targetCanvas: HTMLCanvasElement | null, pageNum: number) => {
      if (!targetCanvas) return;

      const context = targetCanvas.getContext('2d');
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
          console.error('Error rendering PDF:', error);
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

    // Render to expanded canvas when modal is open
    if (pdfExpanded && expandedCanvasRef.current) {
      renderPDF(expandedCanvasRef.current, currentPage);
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

  const authorsDisplay = paper.authors.slice(0, 3).join(', ') +
    (paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : '');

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
    setPdfExpanded(true);
  };

  return (
    <>
      <div
        className="w-full bg-card border border-border shadow-xl overflow-hidden cursor-pointer transition-all duration-300"
        onClick={handleCardClick}
        style={{
          height: 'calc(100vh - 140px)', // Fill screen height minus bottom bar
          minHeight: sp(500),
          borderRadius: sp(16),
        }}
      >
        {/* Mobile Layout - Vertical Stack with Scroll Container */}
        <div
          className="flex flex-col lg:hidden overflow-y-auto transition-all duration-300"
          style={{
            height: 'auto',
            maxHeight: sp(650),
          }}
        >
          {/* Content section with padding */}
          <div style={{ padding: sp(16) }}>
            {/* Title First */}
            <h2 className="font-bold leading-tight" style={{ fontSize: fs(1.25), marginBottom: sp(12) }}>
              {paper.title}
            </h2>

            {/* One-line metadata row */}
            <div className="flex items-center flex-wrap text-muted-foreground" style={{ gap: sp(8), marginBottom: sp(12), fontSize: fs(0.8), lineHeight: 1.4 }}>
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
            <div className="flex flex-wrap" style={{ gap: sp(8), marginBottom: sp(16) }}>
              {paper.categories.slice(0, 5).map(cat => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(3)} ${sp(10)}`, fontSize: fs(0.7) }}
                >
                  {cat}
                </span>
              ))}
            </div>

            {/* TL;DR Block - TODO */}
            <div style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1" style={{ fontSize: fs(0.8), marginBottom: sp(8) }}>
                <span>💡</span> TL;DR
              </h3>
              <p className="text-muted-foreground italic" style={{ fontSize: fs(0.875), lineHeight: 1.5 }}>
                TODO: Summary placeholder
              </p>
            </div>

            {/* Abstract with Show More */}
            <div style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1" style={{ fontSize: fs(0.8), marginBottom: sp(8) }}>
                <span>📝</span> Abstract
              </h3>
              <div style={{ maxHeight: expanded ? 'none' : sp(120), overflow: 'hidden' }}>
                <p className={`text-foreground leading-relaxed whitespace-pre-wrap ${!expanded ? 'line-clamp-5' : ''}`} style={{ fontSize: fs(0.875), lineHeight: 1.5 }}>
                  {paper.abstract}
                </p>
              </div>
              {!expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(true);
                  }}
                  className="text-primary hover:underline mt-2"
                  style={{ fontSize: fs(0.875) }}
                >
                  Show full abstract ▼
                </button>
              )}
              {expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(false);
                  }}
                  className="text-primary hover:underline mt-2"
                  style={{ fontSize: fs(0.875) }}
                >
                  Show less ▲
                </button>
              )}
            </div>

            {/* PDF Preview with Pagination */}
            {!pdfError && (
              <div
                className="bg-muted relative w-full rounded-lg overflow-hidden border border-border"
                style={{
                  height: sp(280),
                  marginBottom: sp(12),
                }}
              >
                {pdfLoading && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-muted-foreground" style={{ fontSize: fs(0.75) }}>Loading preview...</p>
                  </div>
                )}
                <canvas
                  ref={mobileCanvasRef}
                  className={`${pdfLoading ? 'hidden' : 'block'}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                  }}
                />

                {/* Expand Button - Top Right */}
                <button
                  onClick={handleExpandPDF}
                  className="absolute top-2 right-2 flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                >
                  <Maximize2 className="h-4 w-4 text-gray-900" />
                </button>
              </div>
            )}

            {/* Authors */}
            <p className="text-muted-foreground line-clamp-1" style={{ fontSize: fs(0.8), marginBottom: sp(12) }}>
              <span className="font-medium">👤 Authors:</span> {authorsDisplay}
            </p>
          </div>
        </div>

        {/* Desktop Layout - Metadata-first with side thumbnail */}
        <div className="hidden lg:flex" style={{ padding: sp(24) }}>
          {/* Left Side - PDF Preview with Pagination */}
          <div className="flex-shrink-0" style={{ width: sp(240), marginRight: sp(24) }}>
            {!pdfError && (
              <div
                className="bg-muted relative rounded-lg overflow-hidden border border-border"
                style={{
                  height: sp(340),
                  marginBottom: sp(0),
                }}
              >
                {pdfLoading && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="text-muted-foreground text-center px-2" style={{ fontSize: fs(0.75) }}>Loading...</p>
                  </div>
                )}
                <canvas
                  ref={canvasRef}
                  className={`${pdfLoading ? 'hidden' : 'block'}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                  }}
                />

                {/* Expand Button - Top Right */}
                <button
                  onClick={handleExpandPDF}
                  className="absolute top-2 right-2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg"
                >
                  <Maximize2 className="h-4 w-4 text-gray-900" />
                </button>
              </div>
            )}
          </div>

          {/* Right Side - Metadata Content */}
          <div className="flex-1 overflow-y-auto">
            {/* Title First */}
            <h2 className="font-bold leading-tight" style={{ fontSize: fs(1.5), marginBottom: sp(12) }}>
              {paper.title}
            </h2>

            {/* One-line metadata row */}
            <div className="flex items-center flex-wrap text-muted-foreground" style={{ gap: sp(8), marginBottom: sp(16), fontSize: fs(0.875), lineHeight: 1.4 }}>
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
            <div className="flex flex-wrap" style={{ gap: sp(8), marginBottom: sp(16) }}>
              {paper.categories.slice(0, 6).map(cat => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(3)} ${sp(10)}`, fontSize: fs(0.75) }}
                >
                  {cat}
                </span>
              ))}
            </div>

            {/* TL;DR Block - TODO */}
            <div style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1" style={{ fontSize: fs(0.875), marginBottom: sp(8) }}>
                <span>💡</span> TL;DR
              </h3>
              <p className="text-muted-foreground italic" style={{ fontSize: fs(0.95), lineHeight: 1.5 }}>
                TODO: Summary placeholder
              </p>
            </div>

            {/* Abstract with Show More */}
            <div style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1" style={{ fontSize: fs(0.875), marginBottom: sp(8) }}>
                <span>📝</span> Abstract
              </h3>
              <div style={{ maxHeight: expanded ? 'none' : sp(150), overflow: 'hidden' }}>
                <p className={`text-foreground leading-relaxed whitespace-pre-wrap ${!expanded ? 'line-clamp-5' : ''}`} style={{ fontSize: fs(0.95), lineHeight: 1.5 }}>
                  {paper.abstract}
                </p>
              </div>
              {!expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(true);
                  }}
                  className="text-primary hover:underline mt-2"
                  style={{ fontSize: fs(0.875) }}
                >
                  Show full abstract ▼
                </button>
              )}
              {expanded && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(false);
                  }}
                  className="text-primary hover:underline mt-2"
                  style={{ fontSize: fs(0.875) }}
                >
                  Show less ▲
                </button>
              )}
            </div>

            {/* Authors */}
            <p className="text-muted-foreground" style={{ fontSize: fs(0.875), marginBottom: sp(12) }}>
              <span className="font-medium">👤 Authors:</span> {authorsDisplay}
            </p>
          </div>
        </div>
      </div>

      {/* Full-screen PDF Modal */}
      {pdfExpanded && (
        <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center">
          {/* Close Button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPdfExpanded(false);
            }}
            className="absolute top-4 right-4 flex items-center justify-center w-10 h-10 rounded-full bg-white/90 hover:bg-white backdrop-blur-sm transition-all shadow-lg z-10"
          >
            <X className="h-5 w-5 text-gray-900" />
          </button>

          {/* PDF Canvas */}
          <div className="relative w-full h-full flex items-center justify-center p-4">
            {pdfLoading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <p className="text-white text-lg">Loading PDF...</p>
              </div>
            )}
            <canvas
              ref={expandedCanvasRef}
              className={`${pdfLoading ? 'hidden' : 'block'} max-w-full max-h-full`}
              style={{
                objectFit: 'contain',
              }}
            />

            {/* Pagination Controls - Only visible in expanded mode */}
            {totalPages > 1 && !pdfLoading && (
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4">
                <button
                  onClick={handlePrevPage}
                  disabled={currentPage === 1}
                  className="flex items-center justify-center w-12 h-12 rounded-full bg-white/90 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg"
                >
                  <ChevronLeft className="h-6 w-6 text-gray-900" />
                </button>

                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 backdrop-blur-sm shadow-lg">
                  <span className="text-base font-medium text-gray-900">
                    {currentPage} / {totalPages}
                  </span>
                </div>

                <button
                  onClick={handleNextPage}
                  disabled={currentPage === totalPages}
                  className="flex items-center justify-center w-12 h-12 rounded-full bg-white/90 hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg"
                >
                  <ChevronRight className="h-6 w-6 text-gray-900" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
