'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText } from 'lucide-react';
import PdfViewer from './PdfViewer';

interface PdfFirstPageCanvasProps {
  pdfUrl: string;
}

export default function PdfFirstPageCanvas({ pdfUrl }: PdfFirstPageCanvasProps) {
  const [showPreview, setShowPreview] = useState(false);

  if (!showPreview) {
    return (
      <div>
        <Button
          onClick={() => setShowPreview(true)}
          variant="outline"
          className="w-full gap-2"
        >
          <FileText className="h-4 w-4" />
          Preview first page
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">First page preview</h3>
      <div className="border border-border rounded overflow-hidden">
        <PdfViewer
          pdfUrl={pdfUrl}
          className="w-full"
          initialPage={1}
        />
      </div>
    </div>
  );
}
