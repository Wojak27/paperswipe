'use client';

import { useState, useEffect, useCallback } from 'react';
import PdfViewer from './PdfViewer';
import { Loader2, FileText, Users, Calendar, ExternalLink, Link as LinkIcon, Upload, ChevronDown, ChevronUp, CheckCircle } from 'lucide-react';
import { Button } from './ui/button';
import { DBPaper } from '@/lib/papers';
import { PdfUploadPrompt } from './PdfUploadPrompt';
import { useWorkPdfUpload } from '@/hooks/useWorkPdfUpload';

interface PaperPdfViewerProps {
  paper: DBPaper;
  /** Whether to auto-load the PDF. Defaults to true */
  autoLoadPdf?: boolean;
}

function getStorageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/papers/${path}`;
}

export default function PaperPdfViewer({ paper, autoLoadPdf = true }: PaperPdfViewerProps) {
  const [isLoading, setIsLoading] = useState(autoLoadPdf);
  const [showMetadata, setShowMetadata] = useState(true);
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState<string | null>(null);

  // Get the work ID for checking existing uploads
  const workId = paper.id?.replace(/^https:\/\/openalex\.org\//, '') || '';

  // Check for existing uploaded PDF
  const { existingPdfUrl } = useWorkPdfUpload(workId);

  // Set uploaded PDF URL when existing one is found (e.g., on page refresh)
  useEffect(() => {
    if (existingPdfUrl && !uploadedPdfUrl) {
      setUploadedPdfUrl(existingPdfUrl);
      setShowMetadata(false); // Auto-hide metadata when we have an uploaded PDF
    }
  }, [existingPdfUrl, uploadedPdfUrl]);

  // Determine the fallback URL for when PDF fails to load
  // For bioRxiv/medRxiv, use the paper page URL (without .full.pdf)
  const getFallbackUrl = () => {
    if (paper.primary_location?.landing_page_url) {
      return paper.primary_location.landing_page_url;
    }
    // For bioRxiv/medRxiv papers, derive the page URL from pdf_url
    if (paper.best_oa_location?.pdf_url?.includes('biorxiv.org') || paper.best_oa_location?.pdf_url?.includes('medrxiv.org')) {
      return paper.best_oa_location.pdf_url.replace(/\.full\.pdf$/, '');
    }
    return undefined;
  };

  // Prioritize: 1) uploaded PDF, 2) local storage path, 3) direct PDF URL
  const pdfUrl = uploadedPdfUrl
    ? uploadedPdfUrl
    : paper.best_oa_location?.pdf_url
      ? getStorageUrl(paper.best_oa_location.pdf_url)
      : paper.best_oa_location?.pdf_url;

  // Reset states when paper changes
  useEffect(() => {
    setIsLoading(true);
    setShowMetadata(true);
    setUploadedPdfUrl(null);
  }, [paper.id]);

  const handleLoadSuccess = () => {
    setIsLoading(false);
    // Hide metadata after a delay when PDF loads
    setTimeout(() => {
      setShowMetadata(false);
    }, 2000);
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

  // Handle PDF load error
  const handleLoadError = useCallback(() => {
    setIsLoading(false);
  }, []);

  // Handle successful upload
  const handleUploadComplete = useCallback((newPdfUrl: string) => {
    setUploadedPdfUrl(newPdfUrl);
    setShowMetadata(false); // Auto-hide metadata when upload completes
    setRetryCount(prev => prev + 1); // Force reload with new URL
  }, []);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* PDF viewer */}
      <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
        <div className="flex flex-col items-center max-w-4xl mx-auto">
          {/* Collapsed metadata toggle */}
          {!showMetadata && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowMetadata(true)}
              className="mb-4 gap-2"
            >
              <ChevronDown className="h-4 w-4" />
              Show Paper Details
            </Button>
          )}

          {/* Show metadata while PDF is loading or if manually shown */}
          {showMetadata && (
            <div className="w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm">
              {/* Header with collapse button */}
              <div className="flex items-center justify-between mb-4">
                {/* Loading indicator - only show when actually loading PDF */}
                {isLoading ? (
                  <div className="flex items-center gap-2 text-primary">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span className="font-medium">Loading PDF...</span>
                  </div>
                ) : (
                  <span className="text-sm font-medium text-muted-foreground">Paper Details</span>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowMetadata(false)}
                  className="gap-1 h-8"
                >
                  <ChevronUp className="h-4 w-4" />
                  Hide
                </Button>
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
                    {(paper.authorships || [])
                      .map(authorship => authorship?.author?.display_name)
                      .filter(Boolean)
                      .join(', ') || 'Unknown authors'}
                  </div>
                </div>

                {/* Published date */}
                {paper.publication_date && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="text-sm text-muted-foreground">
                      Published: {formatDate(paper.publication_date)}
                    </div>
                  </div>
                )}

                {/* Topics */}
                {paper.topics && paper.topics.map(topic => topic.display_name).length > 0 && (
                  <div className="flex items-start gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground mt-1 flex-shrink-0" />
                    <div className="flex flex-wrap gap-1">
                      {paper.topics.map((topic, index) => (
                        <span
                          key={index}
                          className="inline-block px-2 py-1 text-xs bg-muted text-muted-foreground rounded"
                        >
                          {topic.display_name}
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

                {/* Upload Your Own PDF Section */}
                {workId && (
                  <div className="pt-4 border-t border-border">
                    <h3 className="font-semibold text-sm text-foreground mb-2 flex items-center gap-2">
                      <Upload className="h-4 w-4" />
                      Upload Your Own PDF
                    </h3>
                    <p className="text-xs text-muted-foreground mb-3">
                      Have an institutional copy? Upload it to read here.
                    </p>
                    <PdfUploadPrompt
                      workId={workId}
                      onUploadComplete={handleUploadComplete}
                      compact
                    />
                  </div>
                )}

                {/* Available Sources */}
                {(paper.locations && paper.locations.length > 0) || uploadedPdfUrl ? (() => {
                  // Sort locations: known sources first, then by PDF availability
                  const sortedLocations = [...(paper.locations || [])].sort((a, b) => {
                    // First priority: has PDF
                    const aHasPdf = a.pdf_url ? 1 : 0;
                    const bHasPdf = b.pdf_url ? 1 : 0;
                    if (bHasPdf !== aHasPdf) return bHasPdf - aHasPdf;

                    // Second priority: known source (has display_name)
                    const aKnown = a.source?.display_name ? 1 : 0;
                    const bKnown = b.source?.display_name ? 1 : 0;
                    if (bKnown !== aKnown) return bKnown - aKnown;

                    // Third priority: is open access
                    const aOa = a.is_oa ? 1 : 0;
                    const bOa = b.is_oa ? 1 : 0;
                    return bOa - aOa;
                  });

                  // Split into PDF sources and other sources
                  const pdfSources = sortedLocations.filter(loc => loc.pdf_url);
                  const otherSources = sortedLocations.filter(loc => !loc.pdf_url && loc.landing_page_url);

                  const renderSourceItem = (location: typeof paper.locations[0], index: number) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2 bg-muted/50 rounded-md text-sm"
                    >
                      <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                        <span className="font-medium truncate">
                          {location.source?.display_name || 'Unknown Source'}
                        </span>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {location.source?.type && (
                            <span className="capitalize">{location.source.type}</span>
                          )}
                          {location.version && (
                            <span className="px-1.5 py-0.5 bg-secondary rounded text-xs">
                              {location.version.replace('Version', '')}
                            </span>
                          )}
                          {location.is_oa && (
                            <span className="px-1.5 py-0.5 bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300 rounded text-xs">
                              Open Access
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 ml-2">
                        {location.pdf_url && (
                          <a
                            href={location.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90"
                          >
                            <FileText className="h-3 w-3" />
                            PDF
                          </a>
                        )}
                        {location.landing_page_url && (
                          <a
                            href={location.landing_page_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-border rounded hover:bg-accent"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Page
                          </a>
                        )}
                      </div>
                    </div>
                  );

                  const totalSources = (paper.locations?.length || 0) + (uploadedPdfUrl ? 1 : 0);

                  return (
                    <div className="pt-4 border-t border-border">
                      <h3 className="font-semibold text-sm text-foreground mb-2 flex items-center gap-2">
                        <LinkIcon className="h-4 w-4" />
                        Available Sources ({totalSources})
                      </h3>

                      {/* User Uploaded PDF - shown first and highlighted */}
                      {uploadedPdfUrl && (
                        <div className="mb-3">
                          <h4 className="text-xs font-medium text-green-600 dark:text-green-400 mb-1.5 flex items-center gap-1">
                            <CheckCircle className="h-3 w-3" />
                            Your Uploaded PDF
                          </h4>
                          <div className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md text-sm">
                            <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                              <span className="font-medium truncate text-green-700 dark:text-green-300">
                                Your Institutional Copy
                              </span>
                              <div className="flex items-center gap-2 text-xs text-green-600 dark:text-green-400">
                                <span>Uploaded by you</span>
                                <span className="px-1.5 py-0.5 bg-green-100 dark:bg-green-800 text-green-700 dark:text-green-300 rounded text-xs">
                                  Active
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 ml-2">
                              <a
                                href={uploadedPdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700"
                              >
                                <FileText className="h-3 w-3" />
                                PDF
                              </a>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* PDF Sources */}
                      {pdfSources.length > 0 && (
                        <div className="mb-3">
                          <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                            <FileText className="h-3 w-3" />
                            PDF Available ({pdfSources.length})
                          </h4>
                          <div className="space-y-1.5">
                            {pdfSources.map((location, index) => renderSourceItem(location, index))}
                          </div>
                        </div>
                      )}

                      {/* Other Sources (no PDF) */}
                      {otherSources.length > 0 && (
                        <div>
                          <h4 className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                            <ExternalLink className="h-3 w-3" />
                            Landing Pages Only ({otherSources.length})
                          </h4>
                          <div className="space-y-1.5">
                            {otherSources.map((location, index) => renderSourceItem(location, pdfSources.length + index))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })() : null}
              </div>
            </div>
          )}

          <PdfViewer
            key={`${paper.id}-${retryCount}-${uploadedPdfUrl || ''}`}
            pdfUrl={pdfUrl || ""}
            paperAbsUrl={getFallbackUrl()}
            originalPdfUrl={paper.best_oa_location?.pdf_url || ""}
            className="w-full"
            onLoadSuccess={handleLoadSuccess}
            onLoadError={handleLoadError}
            onRetry={handleRetry}
          />
        </div>
      </div>
    </div>
  );
}
