'use client';

import PdfViewer from './PdfViewer';

interface PaperPdfViewerProps {
  paper: {
    id: string;
    title: string;
    authors: string[];
    pdf_url: string;
  };
}

export default function PaperPdfViewer({ paper }: PaperPdfViewerProps) {
  // Use proxy for PDF URL to avoid CORS issues
  const pdfUrl = `/api/pdf-proxy?paperId=${paper.id}`;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* PDF viewer */}
      <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
        <div className="flex flex-col items-center max-w-4xl mx-auto">
          <PdfViewer
            pdfUrl={pdfUrl}
            className="w-full"
          />
        </div>
      </div>
    </div>
  );
}
