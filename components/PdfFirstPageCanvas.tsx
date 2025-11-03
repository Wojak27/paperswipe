'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

interface PdfFirstPageCanvasProps {
  pdfUrl: string;
}

export default function PdfFirstPageCanvas({ pdfUrl }: PdfFirstPageCanvasProps) {
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleLoadPreview = async () => {
    if (loaded || loading) return;

    setLoading(true);
    setError(false);

    try {
      // Dynamic import of pdf.js
      const pdfjsLib = await import('pdfjs-dist');

      // Set worker
      pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

      // Load PDF
      const loadingTask = pdfjsLib.getDocument(pdfUrl);
      const pdf = await loadingTask.promise;

      // Get first page
      const page = await pdf.getPage(1);

      // Render to canvas
      const canvas = canvasRef.current;
      if (!canvas) return;

      const viewport = page.getViewport({ scale: 1.5 });
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.height = viewport.height;
      canvas.width = viewport.width;

      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      await page.render(renderContext).promise;
      setLoaded(true);
    } catch (err) {
      console.error('Error loading PDF preview:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  if (!loaded && !loading) {
    return (
      <div>
        <Button
          onClick={handleLoadPreview}
          variant="outline"
          className="w-full"
        >
          Preview first page
        </Button>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-sm text-muted-foreground text-center p-4">
        Failed to load preview
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">First page preview</h3>
      {loading && (
        <div className="text-sm text-muted-foreground text-center p-4">
          Loading preview...
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="w-full border border-border rounded"
        style={{ display: loaded ? 'block' : 'none' }}
      />
    </div>
  );
}
