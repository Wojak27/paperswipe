'use client';

import { useState, useEffect } from 'react';
import PdfViewer from './PdfViewer';
import { Loader2, FileText, Users, Calendar } from 'lucide-react';

interface PaperPdfViewerProps {
  paper: {
    id: string;
    title: string;
    authors: string[];
    pdf_url: string;
    abs_url?: string;
    abstract?: string;
    published_at?: string;
    categories?: string[];
    pdf_path?: string;
  };
}

function getStorageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/papers/${path}`;
}

export default function PaperPdfViewer({ paper }: PaperPdfViewerProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [showMetadata, setShowMetadata] = useState(true);
  const [alwaysShowMetadata, setAlwaysShowMetadata] = useState(false);

  // Determine the fallback URL for when PDF fails to load
  // For bioRxiv/medRxiv, use the paper page URL (without .full.pdf)
  const getFallbackUrl = () => {
    if (paper.abs_url) {
      return paper.abs_url;
    }
    // For bioRxiv/medRxiv papers, derive the page URL from pdf_url
    if (paper.pdf_url.includes('biorxiv.org') || paper.pdf_url.includes('medrxiv.org')) {
      return paper.pdf_url.replace(/\.full\.pdf$/, '');
    }
    return undefined;
  };

  // Use proxy for PDF URL to avoid CORS issues and handle rate limiting
  // Prioritize local storage path if available
  const pdfUrl = paper.pdf_path
    ? getStorageUrl(paper.pdf_path)
    : `/api/pdf-proxy?paperId=${paper.id}&pdfUrl=${encodeURIComponent(paper.pdf_url)}`;

  // Load preference from localStorage
  useEffect(() => {
    const savedPreference = localStorage.getItem('alwaysShowPaperMetadata');
    if (savedPreference === 'true') {
      setAlwaysShowMetadata(true);
    }
  }, []);

  // Reset states when paper changes
  useEffect(() => {
    setIsLoading(true);
    setShowMetadata(true);
  }, [paper.id]);

  const handleLoadSuccess = () => {
    setIsLoading(false);

    // If not set to always show, hide metadata after a delay
    if (!alwaysShowMetadata) {
      setTimeout(() => {
        setShowMetadata(false);
      }, 2000); // 2 second delay
    }
  };

  const handleCheckboxChange = (checked: boolean) => {
    setAlwaysShowMetadata(checked);
    localStorage.setItem('alwaysShowPaperMetadata', checked.toString());

    // If checked, show metadata; if unchecked and PDF is loaded, hide after delay
    if (checked) {
      setShowMetadata(true);
    } else if (!isLoading) {
      setTimeout(() => {
        setShowMetadata(false);
      }, 2000);
    }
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

  // Retry logic
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = () => {
    setIsLoading(true);
    setRetryCount(prev => prev + 1);
  };

  // Re-fetch PDF when retryCount changes (by updating the key or similar mechanism)
  // Actually, we can just append a timestamp to the proxy URL to bypass browser cache?
  // Or simpler: change the key of the PdfViewer component to force full remount
  
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* PDF viewer */}
      <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
        <div className="flex flex-col items-center max-w-4xl mx-auto">
          {/* Show metadata while PDF is loading or if always show is enabled */}
          {showMetadata && (
            <div className={`w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm transition-opacity duration-500 ${
              !isLoading && !alwaysShowMetadata ? 'opacity-0' : 'opacity-100'
            }`}>
              {/* Checkbox control */}
              <div className="flex items-center gap-2 mb-4 pb-4 border-b border-border">
                <input
                  type="checkbox"
                  id="always-show-metadata"
                  checked={alwaysShowMetadata}
                  onChange={(e) => handleCheckboxChange(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                />
                <label
                  htmlFor="always-show-metadata"
                  className="text-sm text-muted-foreground cursor-pointer select-none"
                >
                  Always show paper details before PDF
                </label>
              </div>

              {/* Loading indicator */}
              {isLoading && (
                <div className="flex items-center gap-2 mb-4 text-primary">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="font-medium">Loading PDF...</span>
                </div>
              )}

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
            key={`${paper.id}-${retryCount}`}
            pdfUrl={pdfUrl}
            paperAbsUrl={getFallbackUrl()}
            originalPdfUrl={paper.pdf_url}
            className="w-full"
            onLoadSuccess={handleLoadSuccess}
            onRetry={handleRetry}
          />
        </div>
      </div>
    </div>
  );
}
