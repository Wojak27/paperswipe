'use client';

import { useState, useEffect, useRef } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';
import { usePDFCache } from '@/lib/pdfCache';
import * as pdfjsLib from 'pdfjs-dist';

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
  const pdfCache = usePDFCache();
  const [pdfLoading, setPdfLoading] = useState(!pdfCache.hasCache(paper.id));
  const [pdfError, setPdfError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Render PDF first page
  useEffect(() => {
    let cancelled = false;

    const renderPDF = async () => {
      // Always ensure canvas exists
      if (!canvasRef.current) {
        // Retry after a short delay if canvas isn't ready yet
        setTimeout(renderPDF, 100);
        return;
      }

      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      // Check if we have cached data
      const cachedData = pdfCache.getCache(paper.id);
      if (cachedData) {
        // Restore from cache
        canvas.width = cachedData.width;
        canvas.height = cachedData.height;
        context.putImageData(cachedData, 0, 0);
        setPdfLoading(false);
        return;
      }

      // No cache, need to render
      try {
        setPdfLoading(true);
        setPdfError(false);

        // Load PDF through our proxy to avoid CORS issues
        const pdfUrl = `/api/pdf-proxy?paperId=${paper.id}`;
        const loadingTask = pdfjsLib.getDocument(pdfUrl);
        const pdf = await loadingTask.promise;

        if (cancelled) return;

        // Get first page
        const page = await pdf.getPage(1);

        // Set canvas size for rendering with higher quality
        const scale = 1.5; // Higher scale for better quality
        const viewport = page.getViewport({ scale });

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Render PDF page to canvas
        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        if (!cancelled) {
          // Save to cache
          const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
          pdfCache.setCache(paper.id, imageData);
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

    renderPDF();

    return () => {
      cancelled = true;
    };
  }, [paper.id, pdfCache]);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    } else {
      onDetail();
    }
  };

  const authorsDisplay = paper.authors.slice(0, 3).join(', ') +
    (paper.authors.length > 3 ? ` +${paper.authors.length - 3}` : '');

  return (
    <div
      className="w-full bg-card border border-border rounded-2xl shadow-xl overflow-visible cursor-pointer transition-all duration-300"
      onClick={handleCardClick}
      style={{ minHeight: '500px' }}
    >
      <div className="flex flex-col p-4 sm:p-6">
        {/* Title */}
        <h2 className="text-lg sm:text-xl font-bold line-clamp-2 mb-2 sm:mb-3">
          {paper.title}
        </h2>

        {/* PDF First Page Preview */}
        {!pdfError && (
          <div className="mb-3 sm:mb-4 rounded-lg overflow-hidden bg-muted relative" style={{ height: '160px', minHeight: '160px' }}>
            {pdfLoading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <p className="text-xs text-muted-foreground">Loading preview...</p>
              </div>
            )}
            <canvas
              ref={canvasRef}
              className={`${pdfLoading ? 'hidden' : 'block'}`}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'top'
              }}
            />
          </div>
        )}

        {/* Abstract - full display without height restriction */}
        <div className="mb-3 sm:mb-4">
          <p className="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-wrap">
            {paper.abstract}
          </p>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-2 sm:mb-3">
          {paper.categories.slice(0, 4).map(cat => (
            <span
              key={cat}
              className="px-2 py-0.5 sm:py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Authors - moved to bottom */}
        <p className="text-xs sm:text-sm text-muted-foreground mb-1 sm:mb-2 line-clamp-1">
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
    </div>
  );
}
