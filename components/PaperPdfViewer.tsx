"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import PdfViewer from "./PdfViewer";
import {
  Loader2,
  FileText,
  Users,
  Calendar,
  ExternalLink,
  Link as LinkIcon,
  Upload,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Play,
  XCircle,
  Star,
} from "lucide-react";
import { Button } from "./ui/button";
import { DBPaper } from "@/lib/papers";
import { PdfUploadPrompt } from "./PdfUploadPrompt";
import { useWorkPdfUpload } from "@/hooks/useWorkPdfUpload";
import { useApprovedSources } from "@/hooks/useApprovedSources";

// Dynamic import with SSR disabled to avoid window/document errors from pdfjs-dist
const AnnotatedPdfViewer = dynamic(
  () => import("./AnnotatedPdfViewer").then((mod) => mod.AnnotatedPdfViewer),
  { ssr: false, loading: () => <div className="flex items-center justify-center h-full"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div> }
);

interface PaperPdfViewerProps {
  paper: DBPaper;
}

// Track PDF source testing status
type SourceStatus = "untested" | "testing" | "working" | "failed";

export default function PaperPdfViewer({ paper }: PaperPdfViewerProps) {
  const [showMetadata, setShowMetadata] = useState(true);
  const [uploadedPdfUrl, setUploadedPdfUrl] = useState<string | null>(null);

  // Track which PDF URL is currently active in the viewer
  const [activePdfUrl, setActivePdfUrl] = useState<string | null>(null);
  // Track testing status for each PDF URL
  const [sourceStatuses, setSourceStatuses] = useState<
    Record<string, SourceStatus>
  >({});
  // Track which URL is currently being tested
  const [testingUrl, setTestingUrl] = useState<string | null>(null);
  // Track if we're loading the PDF
  const [isLoading, setIsLoading] = useState(false);
  // Option to always show metadata when there are working sources
  const [alwaysShowApproved, setAlwaysShowApproved] = useState(false);

  // Get the work ID
  const workId = paper.id?.replace(/^https:\/\/openalex\.org\//, "") || "";

  // Check for existing uploaded PDF
  const { existingPdfUrl } = useWorkPdfUpload(workId);

  // Check for approved sources
  const {
    sources: approvedSources,
    isLoading: loadingApproved,
    primarySource,
    approveSource,
  } = useApprovedSources(workId);

  // Set uploaded PDF URL when existing one is found (e.g., on page refresh)
  useEffect(() => {
    if (existingPdfUrl && !uploadedPdfUrl) {
      setUploadedPdfUrl(existingPdfUrl);
    }
  }, [existingPdfUrl, uploadedPdfUrl]);

  // Auto-load PDF if there's an approved source
  useEffect(() => {
    if (!loadingApproved && primarySource && !activePdfUrl) {
      // We have an approved source - auto-load it
      setActivePdfUrl(primarySource.pdf_url);
      setIsLoading(true);
      setSourceStatuses((prev) => ({
        ...prev,
        [primarySource.pdf_url]: "working",
      }));
    }
  }, [loadingApproved, primarySource, activePdfUrl]);

  // Also auto-load if there's an uploaded PDF
  useEffect(() => {
    if (uploadedPdfUrl && !activePdfUrl && !primarySource) {
      setActivePdfUrl(uploadedPdfUrl);
      setIsLoading(true);
    }
  }, [uploadedPdfUrl, activePdfUrl, primarySource]);

  // Determine the fallback URL for when PDF fails to load
  const getFallbackUrl = () => {
    if (paper.primary_location?.landing_page_url) {
      return paper.primary_location.landing_page_url;
    }
    if (
      paper.best_oa_location?.pdf_url?.includes("biorxiv.org") ||
      paper.best_oa_location?.pdf_url?.includes("medrxiv.org")
    ) {
      return paper.best_oa_location.pdf_url.replace(/\.full\.pdf$/, "");
    }
    return undefined;
  };

  // Reset states when paper changes
  useEffect(() => {
    setShowMetadata(true);
    setUploadedPdfUrl(null);
    setActivePdfUrl(null);
    setSourceStatuses({});
    setTestingUrl(null);
    setIsLoading(false);
    setRetryCount(0);
  }, [paper.id]);

  const handleLoadSuccess = useCallback(() => {
    setIsLoading(false);
    // If we were testing a URL, mark it as working
    if (testingUrl) {
      setSourceStatuses((prev) => ({ ...prev, [testingUrl]: "working" }));
      setTestingUrl(null);
    }
    // Hide metadata after a delay when PDF loads (unless alwaysShowApproved is enabled)
    if (!alwaysShowApproved) {
      setTimeout(() => {
        setShowMetadata(false);
      }, 2000);
    }
  }, [testingUrl, alwaysShowApproved]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return null;
    try {
      return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return null;
    }
  };

  // Retry logic
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = () => {
    setIsLoading(true);
    setRetryCount((prev) => prev + 1);
  };

  // Handle PDF load error
  const handleLoadError = useCallback(() => {
    setIsLoading(false);
    // If we were testing a URL, mark it as failed
    if (testingUrl) {
      setSourceStatuses((prev) => ({ ...prev, [testingUrl]: "failed" }));
      setTestingUrl(null);
      // Revert to no active URL
      setActivePdfUrl(null);
    }
  }, [testingUrl]);

  // Handle successful upload
  const handleUploadComplete = useCallback((newPdfUrl: string) => {
    setUploadedPdfUrl(newPdfUrl);
    setActivePdfUrl(newPdfUrl);
    setIsLoading(true);
    setShowMetadata(false);
    setRetryCount((prev) => prev + 1);
  }, []);

  // Try a PDF source in the viewer
  const handleTrySource = useCallback((url: string) => {
    setSourceStatuses((prev) => ({ ...prev, [url]: "testing" }));
    setTestingUrl(url);
    setActivePdfUrl(url);
    setIsLoading(true);
    setRetryCount((prev) => prev + 1);
  }, []);

  // Approve a working source (save to database)
  const handleApproveSource = useCallback(
    async (url: string, sourceName?: string) => {
      const success = await approveSource(url, sourceName);
      if (success) {
        // Keep using this source
        setActivePdfUrl(url);
        setShowMetadata(false);
      }
    },
    [approveSource],
  );

  // Check if a URL is approved
  const isApproved = useCallback(
    (url: string) => {
      return approvedSources.some((s) => s.pdf_url === url);
    },
    [approvedSources],
  );

  // Whether we have any PDF to show
  const hasPdfToShow = !!activePdfUrl;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* PDF viewer */}
      <div className="flex-1 overflow-y-auto p-4 bg-muted/20">
        <div className="flex flex-col items-center max-w-4xl mx-auto h-full">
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

          {/* Show metadata */}
          {showMetadata && (
            <div className="w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm">
              {/* Header with collapse button */}
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-muted-foreground">
                  Paper Details
                </span>
                <div className="flex items-center gap-3">
                  {/* Checkbox for always showing when there are working sources */}
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alwaysShowApproved}
                      onChange={(e) => setAlwaysShowApproved(e.target.checked)}
                      className="rounded border-border"
                    />
                    Always show sources
                  </label>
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
                      .map((authorship) => authorship?.author?.display_name)
                      .filter(Boolean)
                      .join(", ") || "Unknown authors"}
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
                {paper.topics &&
                  paper.topics.map((topic) => topic.display_name).length >
                    0 && (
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
                      paperTitle={paper.title}
                      onUploadComplete={handleUploadComplete}
                      compact
                    />
                  </div>
                )}

                {/* Available Sources */}
                {(paper.locations && paper.locations.length > 0) ||
                uploadedPdfUrl
                  ? (() => {
                      // Helper to get the effective PDF URL for a location
                      const getPdfUrl = (loc: (typeof paper.locations)[0]) =>
                        loc.pdf_url ||
                        (loc.landing_page_url?.toLowerCase().includes("pdf")
                          ? loc.landing_page_url
                          : null);

                      // Sort locations: approved first, then known sources, then by PDF availability
                      const sortedLocations = [...(paper.locations || [])].sort(
                        (a, b) => {
                          // First priority: approved
                          const aPdfUrl = getPdfUrl(a);
                          const bPdfUrl = getPdfUrl(b);
                          const aApproved =
                            aPdfUrl && isApproved(aPdfUrl) ? 1 : 0;
                          const bApproved =
                            bPdfUrl && isApproved(bPdfUrl) ? 1 : 0;
                          if (bApproved !== aApproved)
                            return bApproved - aApproved;

                          // Second priority: has PDF
                          const aHasPdf = aPdfUrl ? 1 : 0;
                          const bHasPdf = bPdfUrl ? 1 : 0;
                          if (bHasPdf !== aHasPdf) return bHasPdf - aHasPdf;

                          // Third priority: known source (has display_name)
                          const aKnown = a.source?.display_name ? 1 : 0;
                          const bKnown = b.source?.display_name ? 1 : 0;
                          if (bKnown !== aKnown) return bKnown - aKnown;

                          // Fourth priority: is open access
                          const aOa = a.is_oa ? 1 : 0;
                          const bOa = b.is_oa ? 1 : 0;
                          return bOa - aOa;
                        },
                      );

                      // Split into PDF sources and other sources
                      // Include in PDF sources if: has pdf_url OR landing_page_url contains 'pdf'
                      const pdfSources = sortedLocations.filter((loc) =>
                        getPdfUrl(loc),
                      );
                      const otherSources = sortedLocations.filter(
                        (loc) => !getPdfUrl(loc) && loc.landing_page_url,
                      );

                      const renderSourceItem = (
                        location: (typeof paper.locations)[0],
                        index: number,
                      ) => {
                        // Use pdf_url if available, otherwise use landing_page_url if it looks like a PDF
                        const url = getPdfUrl(location);
                        const status = url ? sourceStatuses[url] : undefined;
                        const isActive = url && activePdfUrl === url;
                        const isTesting = status === "testing";
                        const isWorking = status === "working";
                        const isFailed = status === "failed";
                        const approved = url && isApproved(url);

                        return (
                          <div
                            key={index}
                            className={`flex items-center justify-between p-2 rounded-md text-sm ${
                              approved
                                ? "bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800"
                                : isWorking
                                  ? "bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800"
                                  : isFailed
                                    ? "bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800"
                                    : "bg-muted/50"
                            }`}
                          >
                            <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`font-medium truncate ${
                                    approved
                                      ? "text-yellow-700 dark:text-yellow-300"
                                      : isWorking
                                        ? "text-green-700 dark:text-green-300"
                                        : isFailed
                                          ? "text-red-700 dark:text-red-300"
                                          : ""
                                  }`}
                                >
                                  {location.source?.display_name ||
                                    "Unknown Source"}
                                </span>
                                {/* Approved indicator */}
                                {approved && (
                                  <span className="flex items-center gap-1 px-1.5 py-0.5 bg-yellow-100 dark:bg-yellow-800 text-yellow-700 dark:text-yellow-300 rounded text-xs">
                                    <Star className="h-3 w-3 fill-current" />
                                    Approved
                                  </span>
                                )}
                                {/* Status indicator */}
                                {isTesting && (
                                  <span className="flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded text-xs">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Testing...
                                  </span>
                                )}
                                {isWorking && !approved && (
                                  <span className="flex items-center gap-1 px-1.5 py-0.5 bg-green-100 dark:bg-green-800 text-green-700 dark:text-green-300 rounded text-xs">
                                    <CheckCircle className="h-3 w-3" />
                                    Works
                                  </span>
                                )}
                                {isFailed && (
                                  <span className="flex items-center gap-1 px-1.5 py-0.5 bg-red-100 dark:bg-red-800 text-red-700 dark:text-red-300 rounded text-xs">
                                    <XCircle className="h-3 w-3" />
                                    Failed
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                {location.source?.type && (
                                  <span className="capitalize">
                                    {location.source.type}
                                  </span>
                                )}
                                {location.version && (
                                  <span className="px-1.5 py-0.5 bg-secondary rounded text-xs">
                                    {location.version.replace("Version", "")}
                                  </span>
                                )}
                                {location.is_oa && (
                                  <span className="px-1.5 py-0.5 bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300 rounded text-xs">
                                    Open Access
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 ml-2 flex-wrap justify-end">
                              {/* Try in Viewer button - for untested sources */}
                              {url && !isTesting && !approved && (
                                <button
                                  onClick={() => handleTrySource(url)}
                                  className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded ${
                                    isFailed
                                      ? "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-800"
                                      : "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-800"
                                  }`}
                                  title={
                                    isFailed
                                      ? "Try again in viewer"
                                      : "Try loading in viewer"
                                  }
                                >
                                  <Play className="h-3 w-3" />
                                  {isFailed ? "Retry" : "Try"}
                                </button>
                              )}
                              {/* Approve button - for working sources that aren't approved yet */}
                              {isWorking && !approved && url && (
                                <button
                                  onClick={() =>
                                    handleApproveSource(
                                      url,
                                      location.source?.display_name,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-yellow-500 text-white rounded hover:bg-yellow-600"
                                  title="Approve this source for all users"
                                >
                                  <Star className="h-3 w-3" />
                                  Approve
                                </button>
                              )}
                              {/* Active indicator */}
                              {isActive && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-green-600 text-white rounded">
                                  <CheckCircle className="h-3 w-3" />
                                  Active
                                </span>
                              )}
                              {/* Open in new tab */}
                              {url && (
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90"
                                  title="Open PDF in new tab"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  New Tab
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
                      };

                      const totalSources =
                        (paper.locations?.length || 0) +
                        (uploadedPdfUrl ? 1 : 0);

                      return (
                        <div className="pt-4 border-t border-border">
                          <h3 className="font-semibold text-sm text-foreground mb-2 flex items-center gap-2">
                            <LinkIcon className="h-4 w-4" />
                            Available Sources ({totalSources})
                          </h3>

                          {/* Info about approved sources */}
                          {approvedSources.length === 0 && !uploadedPdfUrl && (
                            <div className="mb-3 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md">
                              <p className="text-xs text-blue-700 dark:text-blue-300">
                                No approved PDF source yet. Try a source below -
                                if it works, approve it so others can use it
                                too!
                              </p>
                            </div>
                          )}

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
                                    {activePdfUrl === uploadedPdfUrl && (
                                      <span className="px-1.5 py-0.5 bg-green-100 dark:bg-green-800 text-green-700 dark:text-green-300 rounded text-xs">
                                        Active
                                      </span>
                                    )}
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
                                {pdfSources.map((location, index) =>
                                  renderSourceItem(location, index),
                                )}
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
                                {otherSources.map((location, index) =>
                                  renderSourceItem(
                                    location,
                                    pdfSources.length + index,
                                  ),
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  : null}
              </div>
            </div>
          )}

          {/* PDF Viewer - only show if we have a PDF to display */}
          {hasPdfToShow ? (
            <>
              {isLoading && (
                <div className="flex items-center gap-2 text-primary mb-4">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="font-medium">Loading PDF...</span>
                </div>
              )}
              <AnnotatedPdfViewer
                key={`${paper.id}-${retryCount}-${activePdfUrl || ""}`}
                pdfUrl={activePdfUrl || ""}
                onLoadSuccess={() => setIsLoading(false)}
              />
            </>
          ) : (
            <div className="w-full p-8 bg-muted/30 rounded-lg border border-dashed border-border text-center">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                No PDF Loaded
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                {loadingApproved
                  ? "Checking for approved sources..."
                  : "Try one of the available sources above to view the PDF in the reader."}
              </p>
              {loadingApproved && (
                <Loader2 className="h-5 w-5 animate-spin mx-auto text-primary" />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
