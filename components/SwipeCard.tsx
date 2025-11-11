'use client';

import { useState, useEffect, useRef } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';
import { usePDFCache } from '@/lib/pdfCache';
import * as pdfjsLib from 'pdfjs-dist';
import { X, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { Button } from './ui/button';

// Set up PDF.js worker (v3 syntax)
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface SwipeCardProps {
  paper: ArxivPaper;
  onDetail: () => void;
  fontScale?: number;
  loadPdf?: boolean; // If false, skip PDF loading (for background cards)
}

export default function SwipeCard({ paper, onDetail, loadPdf = true, fontScale=1 }: SwipeCardProps) {
  // Helper functions for scaling
  const fs = (remSize: number) => `${remSize * fontScale}rem`;
  const sp = (pxSize: number) => `${pxSize * fontScale}px`;

  const [expanded, setExpanded] = useState(false);
  const [pdfExpanded, setPdfExpanded] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [alwaysExpand, setAlwaysExpand] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('alwaysExpandMobile') === 'true';
    }
    return false;
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pdfCache = usePDFCache();
  const [cacheReady, setCacheReady] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const pdfLoadingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null); // Desktop canvas
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile preview canvas
  const expandedCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile expanded canvas
  const pdfDocRef = useRef<any>(null);

  // Sync cache ready state without triggering re-renders from pdfCache object changes
  useEffect(() => {
    if (pdfCache.isReady && !cacheReady) {
      setCacheReady(true);
    }
  }, [pdfCache.isReady, cacheReady]);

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

    // Only set initial state on paper change, don't force it
    if (alwaysExpand && !mobileExpanded) {
      setMobileExpanded(true);
    } else if (!alwaysExpand && paper.id) {
      // Reset to collapsed when paper changes if alwaysExpand is off
      setMobileExpanded(false);
    }
  }, [paper.id, cacheReady]);

  // Handle always expand toggle
  const toggleAlwaysExpand = () => {
    const newValue = !alwaysExpand;
    setAlwaysExpand(newValue);
    setMobileExpanded(newValue);
    if (typeof window !== 'undefined') {
      localStorage.setItem('alwaysExpandMobile', String(newValue));
    }
  };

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

    // Render to expanded canvas if mobile PDF is expanded
    if (pdfExpanded && expandedCanvasRef.current) {
      renderPDF(expandedCanvasRef.current, currentPage);
    }

    return () => {
      cancelled = true;
    };
  }, [paper.id, cacheReady, pdfExpanded, currentPage, loadPdf]);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    }
  };

  const handleMoreInfo = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDetail();
  };

  const handlePdfClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPdfExpanded(true);
  };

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

  const authorsDisplay = paper.authors.slice(0, 3).join(', ') +
    (paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : '');

  return (
    <>
      <div
        className="w-full bg-card border border-border shadow-xl overflow-hidden cursor-pointer transition-all duration-300"
        onClick={handleCardClick}
        style={{
          minHeight: sp(500),
          borderRadius: sp(16),
        }}
      >
        {/* Mobile Layout - Vertical Stack with Scroll Container */}
        <div
          className="flex flex-col lg:hidden overflow-y-auto transition-all duration-300"
          style={{
            height: mobileExpanded ? "100%" : 'auto',
            maxHeight: mobileExpanded ? "none" : sp(850),
          }}
        >
          {/* Always Expand Toggle - At the very top */}
          <div className="px-4 pt-3 pb-2 flex items-center justify-between bg-card">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={alwaysExpand}
                onChange={(e) => {
                  e.stopPropagation();
                  toggleAlwaysExpand();
                }}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <span className="text-muted-foreground" style={{ fontSize: fs(0.75) }}>Expand Paper</span>
            </label>
          </div>

          {/* PDF First Page Preview - Full Width, Expandable on Mobile */}
          {!pdfError && (
            <div
              className="bg-muted relative lg:hidden w-full"
              style={{
                height: mobileExpanded ? "100%" : sp( 300),
                minHeight: sp(mobileExpanded ? 500 : 200),
                marginLeft: 0,
                marginRight: 0,
                transition: 'none',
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
                  objectFit:'cover',
                  objectPosition: 'top'
                }}
              />
              <div className="absolute bottom-2 right-2 flex gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileExpanded(!mobileExpanded);
                  }}
                  className="bg-black/60 text-white rounded hover:bg-black/80 transition-colors"
                  style={{ fontSize: fs(0.75), padding: `${sp(4)} ${sp(8)}` }}
                >
                  {mobileExpanded ? 'Collapse' : 'Expand'}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePdfClick(e);
                  }}
                  className="bg-black/60 text-white rounded hover:bg-black/80 transition-colors"
                  style={{ fontSize: fs(0.75), padding: `${sp(4)} ${sp(8)}` }}
                >
                  Full Screen
                </button>
              </div>
              {/* Page Navigation Controls for Mobile Preview */}
              {totalPages > 1 && (
                <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-background/95 backdrop-blur-sm border border-border rounded-full px-2 py-1 shadow-lg">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    onClick={handlePrevPage}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="h-3 w-3" />
                  </Button>
                  <span className="font-medium text-center" style={{ fontSize: fs(0.75), minWidth: sp(60) }}>
                    {currentPage}/{totalPages}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full"
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Content section with padding */}
          <div style={{ padding: sp(16) }}>
            {/* Title - Now below PDF */}
            <h2 className="font-bold leading-tight" style={{ fontSize: fs(1.125), marginBottom: sp(12) }}>
              {paper.title}
            </h2>

            {/* Abstract */}
            <div style={{ marginBottom: sp(12), maxHeight: mobileExpanded ? 'none' : sp(150), overflow: mobileExpanded ? 'visible' : 'hidden' }}>
              <p className={`text-foreground leading-relaxed whitespace-pre-wrap ${!mobileExpanded ? 'line-clamp-6' : ''}`} style={{ fontSize: fs(0.875) }}>
                {paper.abstract}
              </p>
            </div>

            {/* Categories */}
            <div className="flex flex-wrap" style={{ gap: sp(6), marginBottom: sp(8) }}>
              {paper.categories.slice(0, 4).map(cat => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(2)} ${sp(8)}`, fontSize: fs(0.75) }}
                >
                  {cat}
                </span>
              ))}
            </div>

            {/* Authors */}
            <p className="text-muted-foreground line-clamp-1" style={{ fontSize: fs(0.875), marginBottom: sp(4) }}>
              {authorsDisplay}
            </p>

            {/* Published date */}
            <p className="text-muted-foreground" style={{ fontSize: fs(0.75), marginBottom: sp(12) }}>
              Published {timeAgo(paper.published_at)}
            </p>

            {/* More Info Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleMoreInfo}
              className="w-full flex items-center justify-center"
              style={{ gap: sp(8), fontSize: fs(0.875) }}
            >
              <Info style={{ width: sp(16), height: sp(16) }} />
              More Info
            </Button>
          </div>

          {/* Hint */}
          {!expanded && (
            <p className="text-primary text-center" style={{ fontSize: fs(0.75), padding: `0 ${sp(16)} ${sp(16)} ${sp(16)}` }}>
              Tap to expand, swipe to decide
            </p>
          )}
        </div>

        {/* Desktop Layout - Two Columns */}
        <div className="hidden lg:flex" style={{}}>
          {/* Left Column - Abstract and Metadata (1/3) */}
          <div className="flex flex-col overflow-y-auto border-r border-border" style={{ padding: sp(24), flex:1 }}>
            {/* Title */}
            <h2 className="font-bold leading-tight" style={{ fontSize: fs(1.125), marginBottom: sp(12) }}>
              {paper.title}
            </h2>

            {/* Abstract */}
            <div className="overflow-y-auto" style={{ marginBottom: sp(16), maxHeight: sp(400) }}>
              <h3 className="font-semibold text-muted-foreground uppercase tracking-wide" style={{ fontSize: fs(0.75), marginBottom: sp(8) }}>Abstract</h3>
              <p className="text-foreground leading-relaxed whitespace-pre-wrap" style={{ fontSize: fs(1.2) }}>
                {paper.abstract}
              </p>
            </div>

            {/* Categories */}
            <div style={{ marginBottom: sp(12) }}>
              <h3 className="font-semibold text-muted-foreground uppercase tracking-wide" style={{ fontSize: fs(0.75), marginBottom: sp(8) }}>Categories</h3>
              <div className="flex flex-wrap" style={{ gap: sp(6) }}>
                {paper.categories.slice(0, 6).map(cat => (
                  <span
                    key={cat}
                    className="bg-secondary text-secondary-foreground rounded-full"
                    style={{ padding: `${sp(2)} ${sp(8)}`, fontSize: fs(0.75) }}
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </div>

            {/* Authors */}
            <div style={{ marginBottom: sp(12) }}>
              <h3 className="font-semibold text-muted-foreground uppercase tracking-wide" style={{ fontSize: fs(0.75), marginBottom: sp(4) }}>Authors</h3>
              <p className="text-foreground" style={{ fontSize: fs(0.875) }}>
                {authorsDisplay}
              </p>
            </div>

            {/* Published date */}
            <p className="text-muted-foreground" style={{ fontSize: fs(0.75), marginBottom: sp(12) }}>
              Published {timeAgo(paper.published_at)}
            </p>

            {/* More Info Button */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleMoreInfo}
              className="w-full flex items-center justify-center"
              style={{ gap: sp(8), marginBottom: sp(12), fontSize: fs(1.1) }}
            >
              <Info style={{ width: sp(16), height: sp(16) }} />
              More Info
            </Button>
          </div>

          {/* Right Column - PDF Preview (2/3, Full Height) */}
          {!pdfError && (
            <div className="bg-muted relative flex flex-col items-center justify-start" style={{flex:2}}>
              {pdfLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <p className="text-muted-foreground" style={{ fontSize: fs(0.875) }}>Loading preview...</p>
                </div>
              )}
              <div className="flex items-start justify-center overflow-hidden w-full p-0" style={{height:"100%",aspectRatio:"0.775"}}>
                <canvas
                  ref={canvasRef}
                  className={`${pdfLoading ? 'hidden' : 'block'} max-w-full h-auto`}
                  style={{
                    maxHeight: '100%',
                    objectFit: 'contain'
                  }}
                />
              </div>
              {/* Page Navigation Controls */}
              {totalPages > 1 && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-background/95 backdrop-blur-sm border border-border rounded-full px-4 py-2 shadow-lg">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={handlePrevPage}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="font-medium text-center" style={{ fontSize: fs(0.875), minWidth: sp(80) }}>
                    Page {currentPage} / {totalPages}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full"
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile PDF Expanded Modal */}
      {pdfExpanded && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 lg:hidden"
          onClick={() => setPdfExpanded(false)}
        >
          <button
            className="absolute top-4 right-4 text-white bg-black/50 rounded-full p-2 hover:bg-black/70 transition-colors z-10"
            onClick={() => setPdfExpanded(false)}
          >
            <X className="h-6 w-6" />
          </button>
          <div className="flex-1 flex items-center justify-center overflow-auto max-w-full max-h-full">
            <canvas
              ref={expandedCanvasRef}
              className="max-w-full h-auto"
            />
          </div>
          {/* Page Navigation Controls for Mobile */}
          {totalPages > 1 && (
            <div className="flex items-center gap-3 bg-white/95 backdrop-blur-sm rounded-full px-4 py-3 shadow-lg mt-4">
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={handlePrevPage}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
              <span className="font-medium text-center text-foreground" style={{ fontSize: fs(0.875), minWidth: sp(90) }}>
                Page {currentPage} / {totalPages}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-full"
                onClick={handleNextPage}
                disabled={currentPage === totalPages}
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
