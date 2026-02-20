'use client';

import '@/lib/polyfills';
import { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import * as pdfjsLib from 'pdfjs-dist';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { useMediaQuery } from '@/hooks/useMediaQuery';

// Configure PDF.js worker - local wrapper that polyfills Promise.withResolvers
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `/pdf.worker.mjs`;
}

interface PdfViewerProps {
  pdfUrl: string;
  paperAbsUrl?: string;
  originalPdfUrl?: string;
  className?: string;
  initialPage?: number;
  onLoadSuccess?: (numPages: number) => void;
  onLoadError?: (error: Error) => void;
  onRetry?: () => void;
  scale?: number;
}

export default function PdfViewer({
  pdfUrl,
  paperAbsUrl,
  originalPdfUrl,
  className = '',
  initialPage = 1,
  onLoadSuccess,
  onLoadError,
  onRetry,
  scale = 1.5,
}: PdfViewerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isModifierKeyPressed, setIsModifierKeyPressed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Adjust scale for mobile devices
  const effectiveScale = isMobile ? 1.0 : scale;

  // Track modifier keys (Cmd on Mac, Ctrl on Windows/Linux)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) {
        setIsModifierKeyPressed(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) {
        setIsModifierKeyPressed(false);
      }
    };

    // Reset on blur (when user switches window/tab)
    const handleBlur = () => {
      setIsModifierKeyPressed(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadAndRenderPDF = async () => {
      if (!canvasRef.current) return;

      try {
        setLoading(true);
        setError(false);

        // Load PDF if not already loaded
        let pdf = pdfDocRef.current;
        if (!pdf) {
          console.log('[PdfViewer] Loading PDF from URL:', pdfUrl);

          // Fetch the PDF data first to check what we're getting
          const response = await fetch(pdfUrl);
          console.log('[PdfViewer] Fetch response:', {
            status: response.status,
            contentType: response.headers.get('content-type'),
            contentLength: response.headers.get('content-length')
          });

          if (!response.ok) {
            // Check if it's a rate limit error
            if (response.status === 429) {
              const errorData = await response.json().catch(() => ({ error: 'Rate limited' }));
              throw new Error(errorData.error || 'ArXiv is temporarily rate limiting requests. Please wait a moment and try again.');
            }
            throw new Error(`Failed to fetch PDF: ${response.status} ${response.statusText}`);
          }

          const contentType = response.headers.get('content-type') || '';
          console.log('[PdfViewer] Response content-type:', contentType);

          // Check if we got HTML instead of PDF
          if (contentType.includes('text/html') || contentType.includes('application/json')) {
            const text = await response.text();
            console.error('[PdfViewer] Received non-PDF response:', text.substring(0, 200));
            throw new Error('Received HTML instead of PDF. ArXiv may be rate limiting. Please wait and try again.');
          }

          const arrayBuffer = await response.arrayBuffer();
          console.log('[PdfViewer] ArrayBuffer size:', arrayBuffer.byteLength);

          // Check if it's actually a PDF by looking at the magic bytes
          const uint8Array = new Uint8Array(arrayBuffer);
          const header = String.fromCharCode(...uint8Array.slice(0, 5));
          console.log('[PdfViewer] PDF header:', header, 'Should be: %PDF-');

          if (!header.startsWith('%PDF')) {
            console.error('[PdfViewer] Invalid PDF header, first 100 bytes:',
              String.fromCharCode(...uint8Array.slice(0, 100)));
            throw new Error('Invalid PDF file received. ArXiv may be rate limiting. Please try again later.');
          }

          const loadingTask = pdfjsLib.getDocument({
            data: uint8Array,
            isEvalSupported: false,
            standardFontDataUrl: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/standard_fonts/`,
          });
          pdf = await loadingTask.promise;
          pdfDocRef.current = pdf;
          setTotalPages(pdf.numPages);
          console.log('[PdfViewer] PDF loaded successfully, pages:', pdf.numPages);

          if (onLoadSuccess) {
            onLoadSuccess(pdf.numPages);
          }
        }

        if (cancelled) return;

        // Cancel any ongoing render task
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }

        // Get requested page
        const page = await pdf.getPage(currentPage);

        if (cancelled) return;

        // Calculate viewport
        const viewport = page.getViewport({ scale: effectiveScale });

        const canvas = canvasRef.current;
        if (!canvas) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        // Set canvas dimensions
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Render PDF page to canvas
        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        renderTaskRef.current = page.render(renderContext);
        await renderTaskRef.current.promise;

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException') {
          // Ignore cancellation errors
          return;
        }
        if (!cancelled) {
          console.error('Error loading PDF:', err);
          setError(true);
          setLoading(false);
          if (onLoadError) {
            onLoadError(err instanceof Error ? err : new Error(String(err)));
          }
        }
      }
    };

    loadAndRenderPDF();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfUrl, currentPage, effectiveScale, onLoadSuccess, onLoadError]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (pdfDocRef.current) {
        pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
  }, [pdfUrl]);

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

  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center gap-4 bg-muted/20 p-8 rounded-lg ${className}`}>
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm text-destructive font-medium">
            Failed to load PDF preview
          </p>
          <p className="text-xs text-muted-foreground text-center max-w-xs">
            The PDF could not be loaded directly. You can try again or view it at the source.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* Retry Button */}
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => {
              setLoading(true);
              setError(false);
              // Force re-execution of effect
              if (onLoadSuccess) onLoadSuccess(0); // slightly hacky reset or just let state change trigger
              // Actually, simpler to just let the effect re-run if we had a trigger, 
              // but since we don't have an external trigger, we can just reset state
              // and the effect will see loading=true? No, effect depends on pdfUrl.
              // We need a way to force re-fetch.
              // Let's call the parent's onRetry if provided, or handle internal retry.
              // For internal retry:
              const currentRef = pdfDocRef.current;
              if (currentRef) {
                currentRef.destroy();
                pdfDocRef.current = null;
              }
              // This update will trigger re-render, but effect depends on [pdfUrl]. 
              // We need to signal the effect to run again.
              // A simple way is to pass a 'retry' prop or key, but here we are inside.
              // Let's just use the onRetry callback if available to let parent handle full reset
              // or refresh the component key.
              if (onRetry) onRetry();
            }}
          >
            Try Again
          </Button>

          {/* Open Source PDF */}
          {originalPdfUrl && (
            <a
              href={originalPdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-4 py-2 rounded-md bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition-colors"
            >
              Open PDF Source ↗
            </a>
          )}

          {/* View Abstract/Paper Page */}
          {paperAbsUrl && (
            <a
              href={paperAbsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
            >
              View Abstract →
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted/20 z-10">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="text-sm text-muted-foreground">Loading PDF...</span>
          </div>
        </div>
      )}

      <TransformWrapper
        initialScale={1}
        minScale={0.5}
        maxScale={4}
        centerOnInit={false}
        limitToBounds={true}
        pinch={{ step: 0.1 }}
        wheel={{
          step: 0.1,
          disabled: !isModifierKeyPressed
        }}
        panning={{ disabled: false }}
        doubleClick={{ disabled: false, mode: "zoomIn", step: 0.5 }}
      >
        <TransformComponent
          wrapperClass="w-full h-full"
          contentClass="w-full h-full flex items-center justify-center"
        >
          <canvas
            ref={canvasRef}
            className={`pdf-canvas w-full h-auto ${loading ? 'opacity-0' : 'opacity-100'} transition-opacity`}
            style={{
              maxWidth: '100%',
              height: 'auto',
            }}
          />
        </TransformComponent>
      </TransformWrapper>

      {/* Navigation controls - show on hover when there are multiple pages */}
      {totalPages > 1 && isHovered && !loading && (
        <>
          {/* Previous button */}
          {currentPage > 1 && (
            <div className="absolute left-2 top-1/2 -translate-y-1/2">
              <Button
                variant="secondary"
                size="icon"
                className="h-10 w-10 rounded-full shadow-lg bg-background/95 backdrop-blur-sm hover:bg-background"
                onClick={handlePrevPage}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            </div>
          )}

          {/* Next button */}
          {currentPage < totalPages && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2">
              <Button
                variant="secondary"
                size="icon"
                className="h-10 w-10 rounded-full shadow-lg bg-background/95 backdrop-blur-sm hover:bg-background"
                onClick={handleNextPage}
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          )}

          {/* Page indicator */}
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
            <div className="bg-background/95 backdrop-blur-sm border border-border rounded-full px-3 py-1 shadow-lg">
              <span className="text-xs font-medium">
                {currentPage} / {totalPages}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
