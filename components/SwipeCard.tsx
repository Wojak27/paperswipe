'use client';

import { useState, useEffect, useRef } from 'react';
import { timeAgo } from '@/lib/time';
import { ArxivPaper } from '@/lib/arxiv';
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
  const [pdfLoading, setPdfLoading] = useState(true);
  const [pdfError, setPdfError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Render PDF first page
  useEffect(() => {
    let cancelled = false;

    const renderPDF = async () => {
      // Always ensure canvas exists, even if component is hidden
      if (!canvasRef.current) {
        // Retry after a short delay if canvas isn't ready yet
        setTimeout(renderPDF, 100);
        return;
      }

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

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Render PDF page to canvas
        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        if (!cancelled) {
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
  }, [paper.id]);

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
      className="absolute w-full h-full bg-card border border-border rounded-2xl shadow-xl overflow-hidden cursor-pointer"
      onClick={handleCardClick}
    >
      <div className="h-full flex flex-col p-6">
        {/* Title */}
        <h2 className="text-xl font-bold line-clamp-2 mb-3">
          {paper.title}
        </h2>

        {/* PDF First Page Preview */}
        {!pdfError && (
          <div className="mb-4 rounded-lg overflow-hidden bg-muted relative" style={{ height: '200px' }}>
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

        {/* Abstract - now with full display and scrolling */}
        <div className="flex-1 overflow-y-auto mb-4">
          <p className="text-sm text-foreground">
            {paper.abstract}
          </p>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap gap-2 mb-3">
          {paper.categories.slice(0, 4).map(cat => (
            <span
              key={cat}
              className="px-2 py-1 bg-secondary text-secondary-foreground text-xs rounded-full"
            >
              {cat}
            </span>
          ))}
        </div>

        {/* Authors - moved to bottom */}
        <p className="text-sm text-muted-foreground mb-2">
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
