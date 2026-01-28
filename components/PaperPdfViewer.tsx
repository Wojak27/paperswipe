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
  ChevronUp,
  CheckCircle,
  Play,
  XCircle,
  Star,
  Info,
} from "lucide-react";
import { Button } from "./ui/button";
import { DBPaper } from "@/lib/papers";
import { PdfUploadPrompt } from "./PdfUploadPrompt";
import { useWorkPdfUpload } from "@/hooks/useWorkPdfUpload";
import { useApprovedSources } from "@/hooks/useApprovedSources";
import PaperReferencesSection from "./PaperReferencesSection";
import MetadataDrawer from "./MetadataDrawer";
import { Skeleton, MetadataSkeleton, ReferencesSectionSkeleton } from "./ui/skeleton";

// Dynamically import AnnotatedPdfViewer to avoid SSR issues with @embedpdf library
const AnnotatedPdfViewer = dynamic(() => import("./AnnotatedPdfViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full bg-muted/30">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Loading PDF viewer...</span>
      </div>
    </div>
  ),
});

interface PaperPdfViewerProps {
  paper: DBPaper;
  /** Project ID for annotation support - only enable annotations when in a project context */
  projectId?: string;
  /** Enable PDF annotations (requires projectId) */
  enableAnnotations?: boolean;
}

// Track PDF source testing status
type SourceStatus = "untested" | "testing" | "working" | "failed";

export default function PaperPdfViewer({
  paper,
  projectId,
  enableAnnotations = false,
}: PaperPdfViewerProps) {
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
  // Option to always show PDF (metadata in drawer) vs metadata first (inline)
  const [alwaysShowPdf, setAlwaysShowPdf] = useState(true);
  // Metadata drawer state
  const [metadataDrawerOpen, setMetadataDrawerOpen] = useState(false);

  // Get the work ID
  const workId = paper.id?.replace(/^https:\/\/openalex\.org\//, "") || "";

  // Check for existing uploaded PDF
  const { existingPdfUrl } = useWorkPdfUpload(workId);

  // Check for approved sources and test stats
  const {
    sources: approvedSources,
    isLoading: loadingApproved,
    primarySource,
    testStats,
    approveSource,
    logTestResult,
  } = useApprovedSources(workId);

  // Set uploaded PDF URL when existing one is found (e.g., on page refresh)
  useEffect(() => {
    if (existingPdfUrl && !uploadedPdfUrl) {
      setUploadedPdfUrl(existingPdfUrl);
    }
  }, [existingPdfUrl, uploadedPdfUrl]);

  // Get the paper's own PDF URL (from best_oa_location or pdf_url field)
  const paperPdfUrl = paper.best_oa_location?.pdf_url || paper.pdf_url || null;

  // Auto-load PDF - priority: 1) User's uploaded PDF, 2) Approved source, 3) Paper's own PDF URL
  useEffect(() => {
    // Don't auto-load if already have an active PDF
    if (activePdfUrl) return;

    // Priority 1: User's own uploaded PDF (highest priority)
    if (uploadedPdfUrl) {
      setActivePdfUrl(uploadedPdfUrl);
      setIsLoading(true);
      return;
    }

    // Wait for approved sources check to complete
    if (loadingApproved) return;

    // Priority 2: Approved source
    if (primarySource) {
      setActivePdfUrl(primarySource.pdf_url);
      setIsLoading(true);
      setSourceStatuses((prev) => ({
        ...prev,
        [primarySource.pdf_url]: "working",
      }));
      return;
    }

    // Priority 3: Paper's own PDF URL (fallback when no approved source)
    if (paperPdfUrl) {
      setActivePdfUrl(paperPdfUrl);
      setIsLoading(true);
    }
  }, [uploadedPdfUrl, loadingApproved, primarySource, activePdfUrl, paperPdfUrl]);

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

  // Reset states when paper changes (but not when toggle changes)
  useEffect(() => {
    setUploadedPdfUrl(null);
    setActivePdfUrl(null);
    setSourceStatuses({});
    setTestingUrl(null);
    setIsLoading(false);
    setRetryCount(0);
    setMetadataDrawerOpen(false);
  }, [paper.id]);

  // Update metadata visibility when toggle changes or paper changes
  useEffect(() => {
    // When alwaysShowPdf is on, we start with metadata hidden (will show in drawer)
    // When off, we show metadata inline first
    setShowMetadata(!alwaysShowPdf);
  }, [paper.id, alwaysShowPdf]);

  const handleLoadSuccess = useCallback(() => {
    setIsLoading(false);
    // If we were testing a URL, mark it as working and log the result
    if (testingUrl) {
      setSourceStatuses((prev) => ({ ...prev, [testingUrl]: "working" }));
      // Log successful test to database
      logTestResult(testingUrl, true);
      setTestingUrl(null);
    }
    // Hide inline metadata after a delay when PDF loads (if alwaysShowPdf is enabled)
    if (alwaysShowPdf) {
      setTimeout(() => {
        setShowMetadata(false);
      }, 1000);
    }
  }, [testingUrl, alwaysShowPdf, logTestResult]);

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
    // If we were testing a URL, mark it as failed and log the result
    if (testingUrl) {
      setSourceStatuses((prev) => ({ ...prev, [testingUrl]: "failed" }));
      // Log failed test to database
      logTestResult(testingUrl, false, undefined, "PDF failed to load");
      setTestingUrl(null);
      // Revert to no active URL
      setActivePdfUrl(null);
    }
  }, [testingUrl, logTestResult]);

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
        <div className="flex flex-col items-center max-w-4xl mx-auto">
          {/* Show metadata inline (when alwaysShowPdf is off OR initially loading) */}
          {showMetadata && (
            <div className="w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm">
              {/* Header with toggle and collapse button */}
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-muted-foreground">
                  Paper Details
                </span>
                <div className="flex items-center gap-3">
                  {/* Toggle for always showing PDF first */}
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alwaysShowPdf}
                      onChange={(e) => setAlwaysShowPdf(e.target.checked)}
                      className="rounded border-border"
                    />
                    Always show PDF
                  </label>
                  {!alwaysShowPdf && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowMetadata(false)}
                      className="gap-1 h-8"
                    >
                      <ChevronUp className="h-4 w-4" />
                      Hide
                    </Button>
                  )}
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

                {/* References and Related Works */}
                <PaperReferencesSection
                  referencedWorks={paper.referenced_works}
                  relatedWorks={paper.related_works}
                  compact
                />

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
              {isLoading && !(enableAnnotations && projectId) && (
                <div className="w-full mb-4 space-y-4">
                  {/* PDF toolbar skeleton */}
                  <div className="flex items-center justify-between p-3 bg-background border rounded-lg">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-8 w-8" />
                      <Skeleton className="h-8 w-8" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-8 w-8" />
                      <Skeleton className="h-8 w-8" />
                      <Skeleton className="h-8 w-20" />
                    </div>
                  </div>
                  {/* PDF page skeleton */}
                  <div className="bg-background border rounded-lg p-4 space-y-3">
                    <Skeleton className="h-6 w-3/4 mx-auto" />
                    <Skeleton className="h-4 w-1/2 mx-auto" />
                    <div className="space-y-2 pt-4">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-4/5" />
                    </div>
                    <Skeleton className="h-48 w-full mt-4" />
                    <div className="space-y-2 pt-4">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                    </div>
                  </div>
                </div>
              )}
              {enableAnnotations && projectId ? (
                <AnnotatedPdfViewer
                  key={`annotated-${paper.id}-${activePdfUrl || ""}`}
                  pdfUrl={activePdfUrl || ""}
                  workId={workId}
                  projectId={projectId}
                  className="w-full h-full"
                />
              ) : (
                <PdfViewer
                  key={`${paper.id}-${retryCount}-${activePdfUrl || ""}`}
                  pdfUrl={activePdfUrl || ""}
                  paperAbsUrl={getFallbackUrl()}
                  originalPdfUrl={paper.best_oa_location?.pdf_url || ""}
                  className="w-full"
                  onLoadSuccess={handleLoadSuccess}
                  onLoadError={handleLoadError}
                  onRetry={handleRetry}
                />
              )}
            </>
          ) : loadingApproved ? (
            <div className="w-full space-y-4">
              {/* Loading sources skeleton */}
              <div className="bg-background border rounded-lg p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-5 w-5 rounded-full" />
                  <Skeleton className="h-5 w-48" />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-md">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-5 w-16 rounded" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-7 w-14 rounded" />
                      <Skeleton className="h-7 w-18 rounded" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-md">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-5 w-20 rounded" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-7 w-14 rounded" />
                      <Skeleton className="h-7 w-18 rounded" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-md">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-5 w-14 rounded" />
                    </div>
                    <div className="flex gap-2">
                      <Skeleton className="h-7 w-14 rounded" />
                      <Skeleton className="h-7 w-18 rounded" />
                    </div>
                  </div>
                </div>
              </div>
              {/* PDF viewer placeholder skeleton */}
              <div className="bg-muted/30 rounded-lg border border-dashed p-8">
                <div className="flex flex-col items-center gap-4">
                  <Skeleton className="h-12 w-12 rounded" />
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-48" />
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full p-8 bg-muted/30 rounded-lg border border-dashed border-border text-center">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">
                No PDF Loaded
              </h3>
              <p className="text-sm text-muted-foreground mb-4">
                Try one of the available sources above to view the PDF in the reader.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Metadata Drawer for alwaysShowPdf mode */}
      <MetadataDrawer
        paper={paper}
        open={metadataDrawerOpen}
        onClose={() => setMetadataDrawerOpen(false)}
      />
    </div>
  );
}
