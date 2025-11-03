'use client';

import { useState, useEffect, useRef } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';
import { usePDFCache } from '@/lib/pdfCache';
import * as pdfjsLib from 'pdfjs-dist';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';

// Set up PDF.js worker (v3 syntax)
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface SwipeCardProps {
  paper: ArxivPaper;
  onDetail: () => void;
}

export default function SwipeCard({ paper, onDetail }: SwipeCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [pdfExpanded, setPdfExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pdfCache = usePDFCache();
  const [pdfLoading, setPdfLoading] = useState(!pdfCache.hasCache(paper.id));
  const [pdfError, setPdfError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null); // Desktop canvas
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile preview canvas
  const expandedCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile expanded canvas
  const pdfDocRef = useRef<any>(null);

  // Reset pagination when paper changes
  useEffect(() => {
    setCurrentPage(1);
    setTotalPages(1);
    pdfDocRef.current = null;
  }, [paper.id]);

  // Render PDF page to canvas
  useEffect(() => {
    let cancelled = false;

    const renderPDF = async (targetCanvas: HTMLCanvasElement | null, pageNum: number) => {
      if (!targetCanvas) return;

      const context = targetCanvas.getContext('2d');
      if (!context) return;

      // Check if we have cached data for page 1
      if (pageNum === 1) {
        const cachedData = pdfCache.getCache(paper.id);
        if (cachedData) {
          targetCanvas.width = cachedData.width;
          targetCanvas.height = cachedData.height;
          context.putImageData(cachedData, 0, 0);
          setPdfLoading(false);
          return;
        }
      }

      // No cache or not page 1, need to render
      try {
        setPdfLoading(true);
        setPdfError(false);

        // Load PDF through our proxy to avoid CORS issues
        let pdf = pdfDocRef.current;
        if (!pdf) {
          const pdfUrl = `/api/pdf-proxy?paperId=${paper.id}`;
          const loadingTask = pdfjsLib.getDocument(pdfUrl);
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

        if (!cancelled) {
          // Save to cache only for page 1
          if (pageNum === 1) {
            const imageData = context.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
            pdfCache.setCache(paper.id, imageData);
          }
          setPdfLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Error rendering PDF:', error);
          setPdfError(true);
          setPdfLoading(false);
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
  }, [paper.id, pdfCache, pdfExpanded, currentPage]);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    } else {
      onDetail();
    }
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
        className="w-full bg-card border border-border rounded-2xl shadow-xl overflow-hidden cursor-pointer transition-all duration-300"
        onClick={handleCardClick}
        style={{ minHeight: '500px', maxHeight: '85vh' }}
      >
        {/* Mobile Layout - Vertical Stack with Scroll Container */}
        <div className="flex flex-col p-4 sm:p-6 md:hidden overflow-y-auto h-full">
          {/* Title */}
          <h2 className="text-lg font-bold line-clamp-2 mb-2">
            {paper.title}
          </h2>

          {/* PDF First Page Preview - Expandable on Mobile */}
          {!pdfError && (
            <div
              className="mb-3 rounded-lg overflow-hidden bg-muted relative cursor-pointer hover:opacity-90 transition-opacity md:hidden"
              style={{ height: '160px', minHeight: '160px' }}
              onClick={handlePdfClick}
            >
              {pdfLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <p className="text-xs text-muted-foreground">Loading preview...</p>
                </div>
              )}
              <canvas
                ref={mobileCanvasRef}
                className={`${pdfLoading ? 'hidden' : 'block'}`}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'top'
                }}
              />
              <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
                Tap to expand
              </div>
            </div>
          )}

          {/* Abstract */}
          <div className="mb-3">
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
              {paper.abstract}
            </p>
          </div>

          {/* Categories */}
          <div className="flex flex-wrap gap-1.5 mb-2">
            {paper.categories.slice(0, 4).map(cat => (
              <span
                key={cat}
                className="px-2 py-0.5 bg-secondary text-secondary-foreground text-xs rounded-full"
              >
                {cat}
              </span>
            ))}
          </div>

          {/* Authors */}
          <p className="text-sm text-muted-foreground mb-1 line-clamp-1">
            {authorsDisplay}
          </p>

          {/* Published date */}
          <p className="text-xs text-muted-foreground">
            Published {timeAgo(paper.published_at)}
          </p>

          {/* Hint */}
          {!expanded && (
            <p className="text-xs text-primary mt-2 text-center">
              Tap to expand, swipe to decide
            </p>
          )}
        </div>

        {/* Desktop Layout - Two Columns */}
        <div className="hidden md:flex" style={{ height: '85vh', maxHeight: '85vh' }}>
          {/* Left Column - Abstract and Metadata (1/3) */}
          <div className="w-1/3 p-6 flex flex-col overflow-y-auto border-r border-border">
            {/* Title */}
            <h2 className="text-lg font-bold mb-3 leading-tight">
              {paper.title}
            </h2>

            {/* Abstract */}
            <div className="mb-4 flex-grow">
              <h3 className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Abstract</h3>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                {paper.abstract}
              </p>
            </div>

            {/* Categories */}
            <div className="mb-3">
              <h3 className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">Categories</h3>
              <div className="flex flex-wrap gap-1.5">
                {paper.categories.slice(0, 6).map(cat => (
                  <span
                    key={cat}
                    className="px-2 py-0.5 bg-secondary text-secondary-foreground text-xs rounded-full"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </div>

            {/* Authors */}
            <div className="mb-3">
              <h3 className="text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">Authors</h3>
              <p className="text-sm text-foreground">
                {authorsDisplay}
              </p>
            </div>

            {/* Published date */}
            <p className="text-xs text-muted-foreground mb-3">
              Published {timeAgo(paper.published_at)}
            </p>

            {/* Hint */}
            {!expanded && (
              <p className="text-xs text-primary mt-auto text-center py-2 border-t border-border">
                Click to expand, swipe to decide
              </p>
            )}
          </div>

          {/* Right Column - PDF Preview (2/3, Full Height) */}
          {!pdfError && (
            <div className="w-2/3 bg-muted relative flex flex-col items-center justify-start">
              {pdfLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <p className="text-sm text-muted-foreground">Loading preview...</p>
                </div>
              )}
              <div className="flex-1 flex items-start justify-center overflow-hidden w-full p-4">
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
                  <span className="text-sm font-medium min-w-[80px] text-center">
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
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4 md:hidden"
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
              <span className="text-sm font-medium min-w-[90px] text-center text-foreground">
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
