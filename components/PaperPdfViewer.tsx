'use client';

import { useState } from 'react';
import PdfViewer from './PdfViewer';
import { Loader2, FileText, Users, Calendar } from 'lucide-react';

interface PaperPdfViewerProps {
  paper: {
    id: string;
    title: string;
    authors: string[];
    pdf_url: string;
    abstract?: string;
    published_at?: string;
    categories?: string[];
  };
}

export default function PaperPdfViewer({ paper }: PaperPdfViewerProps) {
  const [isLoading, setIsLoading] = useState(true);

  // Use proxy for PDF URL to avoid CORS issues
  const pdfUrl = `/api/pdf-proxy?paperId=${paper.id}`;

  const handleLoadSuccess = () => {
    setIsLoading(false);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return null;
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    } catch {
      return null;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* PDF viewer */}
      <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
        <div className="flex flex-col items-center max-w-4xl mx-auto">
          {/* Show metadata while PDF is loading */}
          {isLoading && (
            <div className="w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm">
              {/* Loading indicator */}
              <div className="flex items-center gap-2 mb-4 text-primary">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="font-medium">Loading PDF...</span>
              </div>

              {/* Paper metadata */}
              <div className="space-y-4">
                {/* Title */}
                <div>
                  <h2 className="text-2xl font-bold text-foreground mb-2">
                    {paper.title}
                  </h2>
                </div>

                {/* Authors */}
                <div className="flex items-start gap-2">
                  <Users className="h-4 w-4 text-muted-foreground mt-1 flex-shrink-0" />
                  <div className="text-sm text-muted-foreground">
                    {paper.authors.join(', ')}
                  </div>
                </div>

                {/* Published date */}
                {paper.published_at && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="text-sm text-muted-foreground">
                      Published: {formatDate(paper.published_at)}
                    </div>
                  </div>
                )}

                {/* Categories */}
                {paper.categories && paper.categories.length > 0 && (
                  <div className="flex items-start gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground mt-1 flex-shrink-0" />
                    <div className="flex flex-wrap gap-1">
                      {paper.categories.map((category, index) => (
                        <span
                          key={index}
                          className="inline-block px-2 py-1 text-xs bg-muted text-muted-foreground rounded"
                        >
                          {category}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Abstract */}
                {paper.abstract && (
                  <div className="pt-4 border-t border-border">
                    <h3 className="font-semibold text-sm text-foreground mb-2">
                      Abstract
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                      {paper.abstract}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <PdfViewer
            pdfUrl={pdfUrl}
            className="w-full"
            onLoadSuccess={handleLoadSuccess}
          />
        </div>
      </div>
    </div>
  );
}
