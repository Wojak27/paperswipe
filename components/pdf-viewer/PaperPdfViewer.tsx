"use client";

import "@/lib/polyfills";
import { useState, useEffect, useCallback, useMemo, forwardRef, useImperativeHandle } from "react";
import dynamic from "next/dynamic";
import {
  Loader2,
  FileText,
  Users,
  Calendar,
  ExternalLink,
  Link as LinkIcon,
  Upload,
  CheckCircle,
  Play,
  XCircle,
  Star,
} from "lucide-react";
import { DBPaper } from "@/lib/papers";
import { PdfUploadPrompt } from "./PdfUploadPrompt";
import PaperReferencesSection from "@/components/paper-details/PaperReferencesSection";
import { useWorkPdfUpload } from "@/hooks/useWorkPdfUpload";
import { useApprovedSources } from "@/hooks/useApprovedSources";
import { usePDFCache } from "@/lib/pdfCache";
import { trackEvent } from "@/lib/clarity";
import { reactLocalStorage } from "reactjs-localstorage";

function extractDomain(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

// Dynamic import with SSR disabled to avoid window/document errors from pdfjs-dist
// No loading fallback - parent skeleton handles the loading state
const AnnotatedPdfViewer = dynamic(
  () => import("./AnnotatedPdfViewer").then((mod) => mod.AnnotatedPdfViewer),
  { ssr: false, loading: () => null }
);

export interface NoPdfInfo {
  title: string;
  locations: DBPaper['locations'];
  id: string;
}

export interface PaperPdfViewerHandle {
  uploadPdf: (file: File) => Promise<void>;
}

interface PaperPdfViewerProps {
  paper: DBPaper;
  showPdf?: boolean;
  projectId?: string;
  enableAnnotations?: boolean;
  onPdfLoaded?: () => void;
  onNoPdf?: (info: NoPdfInfo) => void;
  onPageChange?: (currentPage: number, totalPages: number) => void;
  initialPage?: number;
  projectPapers?: DBPaper[];
  projectName?: string;
  onNoteSaved?: () => void;
}

// Track PDF source testing status
type SourceStatus = "untested" | "testing" | "working" | "failed";

// Helper to construct proxy URL for PDFs (avoids CORS issues)
function getProxiedPdfUrl(paperId: string, pdfUrl: string, doi?: string | null): string {
  // Skip proxying for already-proxied URLs or local URLs
  if (pdfUrl.startsWith('/api/pdf-proxy') || pdfUrl.startsWith('blob:')) {
    return pdfUrl;
  }

  const proxyParams = new URLSearchParams({
    paperId,
    pdfUrl,
  });

  if (doi) {
    proxyParams.append('doi', doi);
  }

  return `/api/pdf-proxy?${proxyParams.toString()}`;
}

// localStorage cache for papers with no available PDF (7-day TTL)
const NO_PDF_CACHE_KEY = "pdf-no-pdf-cache";
const NO_PDF_CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

function getNoPdfCache(): Record<string, number> {
  return reactLocalStorage.getObject(NO_PDF_CACHE_KEY, {}) as Record<string, number>;
}

function markNoPdf(paperId: string) {
  const cache = getNoPdfCache();
  cache[paperId] = Date.now();
  reactLocalStorage.setObject(NO_PDF_CACHE_KEY, cache);
}

export function clearNoPdfCache(paperId: string) {
  const cache = getNoPdfCache();
  delete cache[paperId];
  reactLocalStorage.setObject(NO_PDF_CACHE_KEY, cache);
}

export function isCachedNoPdf(paperId: string): boolean {
  const cache = getNoPdfCache();
  const ts = cache[paperId];
  if (!ts) return false;
  if (Date.now() - ts > NO_PDF_CACHE_TTL) {
    clearNoPdfCache(paperId);
    return false;
  }
  return true;
}

const PaperPdfViewer = forwardRef<PaperPdfViewerHandle, PaperPdfViewerProps>(function PaperPdfViewer({ paper, showPdf = true, projectId, onPdfLoaded, onNoPdf, onPageChange, initialPage, projectPapers, projectName, onNoteSaved }, ref) {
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
  // Track if we've completed checking sources for the current paper
  const [hasCheckedSources, setHasCheckedSources] = useState(false);
  // Resolved PDF URL (blob URL from cache or proxy URL)
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string | null>(null);

  // Get the work ID
  const workId = paper.id?.replace(/^https:\/\/openalex\.org\//, "") || "";

  // PDF cache (IndexedDB)
  const pdfCache = usePDFCache();

  // Check for existing uploaded PDF (also provides upload actions for PdfUploadPrompt)
  const pdfUpload = useWorkPdfUpload(workId);
  const { existingPdfUrl, isCheckingUpload } = pdfUpload;

  // Check for approved sources
  const {
    sources: approvedSources,
    isLoading: loadingApproved,
    primarySource,
    approveSource,
  } = useApprovedSources(workId);

  // Sync uploaded PDF URL with hook state (set on discovery, clear on removal)
  useEffect(() => {
    if (existingPdfUrl && !uploadedPdfUrl) {
      setUploadedPdfUrl(existingPdfUrl);
    } else if (!existingPdfUrl && uploadedPdfUrl) {
      setUploadedPdfUrl(null);
      // Fall back to next available source
      if (activePdfUrl === uploadedPdfUrl) {
        setActivePdfUrl(null);
      }
    }
  }, [existingPdfUrl, uploadedPdfUrl, activePdfUrl]);

  // Helper to check if URL is a valid direct PDF URL (not a DOI resolver)
  const isValidPdfUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    // DOI URLs are resolvers, not direct PDF links
    if (url.includes('doi.org')) return false;
    // Must be http/https
    if (!url.startsWith('http')) return false;
    return true;
  };

  // Get first available PDF URL from paper locations (excluding DOI resolvers)
  const firstAvailablePdfUrl = useMemo(() => {
    // Check best_oa_location first
    if (isValidPdfUrl(paper.best_oa_location?.pdf_url)) {
      return paper.best_oa_location!.pdf_url;
    }
    // Check open_access url
    if (isValidPdfUrl(paper.open_access?.oa_url)) {
      return paper.open_access!.oa_url;
    }
    // Check primary_location
    if (isValidPdfUrl(paper.primary_location?.pdf_url)) {
      return paper.primary_location!.pdf_url;
    }
    // Check all locations
    const locationWithPdf = paper.locations?.find(loc => isValidPdfUrl(loc.pdf_url));
    return locationWithPdf?.pdf_url || null;
  }, [paper]);

  // Auto-load PDF with priority: user-uploaded first, then approved, then any open source
  useEffect(() => {
    if (activePdfUrl) return; // Already have an active PDF

    // Priority 1: User-uploaded PDF
    if (uploadedPdfUrl) {
      setActivePdfUrl(uploadedPdfUrl);
      setIsLoading(true);
      return;
    }

    // Wait for both checks to complete before falling back
    if (isCheckingUpload || loadingApproved) return;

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

    // Priority 3: Any available open source PDF from paper locations (skip already-failed URLs)
    if (firstAvailablePdfUrl && sourceStatuses[firstAvailablePdfUrl] !== "failed") {
      setActivePdfUrl(firstAvailablePdfUrl);
      setIsLoading(true);
    }
  }, [isCheckingUpload, loadingApproved, primarySource, activePdfUrl, uploadedPdfUrl, firstAvailablePdfUrl, sourceStatuses]);

  // Reset states when paper changes
  useEffect(() => {
    // Revoke previous blob URL to avoid memory leaks
    if (resolvedPdfUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(resolvedPdfUrl);
    }
    setUploadedPdfUrl(null);
    setActivePdfUrl(null);
    setResolvedPdfUrl(null);
    setTestingUrl(null);
    setIsLoading(false);
    setRetryCount(0);
    setHasCheckedSources(false);

    // If this paper is cached as having no PDF, pre-mark sources as failed
    // so we skip fetching and immediately show the "No PDF" UI
    if (isCachedNoPdf(paper.id)) {
      const pdfUrl = (() => {
        if (isValidPdfUrl(paper.best_oa_location?.pdf_url)) return paper.best_oa_location!.pdf_url;
        if (isValidPdfUrl(paper.open_access?.oa_url)) return paper.open_access!.oa_url;
        if (isValidPdfUrl(paper.primary_location?.pdf_url)) return paper.primary_location!.pdf_url;
        const loc = paper.locations?.find(l => isValidPdfUrl(l.pdf_url));
        return loc?.pdf_url || null;
      })();
      setSourceStatuses(pdfUrl ? { [pdfUrl]: "failed" } : {});
    } else {
      setSourceStatuses({});
    }
  }, [paper.id]);

  // Resolve PDF: check IndexedDB cache first, then fetch from proxy and cache.
  // IMPORTANT: wait for pdfCache.isReady before doing anything, otherwise we
  // skip the cache check and fetch from the server unnecessarily.
  // NOTE: showPdf is intentionally NOT a dependency here — the resolved URL
  // persists across show/hide toggles so we never re-fetch from the proxy.
  useEffect(() => {
    if (!activePdfUrl) {
      setResolvedPdfUrl(null);
      return;
    }

    // Wait for IndexedDB cache to be ready before checking/fetching
    if (!pdfCache.isReady) return;

    let cancelled = false;
    const paperId = paper.id;

    (async () => {
      // Check IndexedDB cache first
      const cached = await pdfCache.getCache(paperId);
      if (cached && !cancelled) {
        const blobUrl = URL.createObjectURL(cached);
        setResolvedPdfUrl(blobUrl);
        return;
      }

      if (cancelled) return;

      // Not cached — fetch from proxy, cache the blob, serve as blob URL
      const proxyUrl = getProxiedPdfUrl(paperId, activePdfUrl, paper.doi);
      try {
        const response = await fetch(proxyUrl);
        if (cancelled) return;
        if (!response.ok) {
          // Check if this is an expected/permanent failure (blocked domain, DOI resolver, etc.)
          // In that case, don't retry — mark as failed and clear activePdfUrl so the noPdf UI shows
          if (response.status === 400 || response.status === 403) {
            setSourceStatuses((prev) => ({ ...prev, [activePdfUrl]: "failed" }));
            setActivePdfUrl(null);
            setIsLoading(false);
            markNoPdf(paper.id);
          } else {
            setResolvedPdfUrl(proxyUrl); // transient error — let pdf.js retry
          }
          return;
        }
        const blob = await response.blob();
        if (cancelled) return;

        // Cache in IndexedDB
        pdfCache.setCache(paperId, blob).catch(() => {});

        const blobUrl = URL.createObjectURL(blob);
        setResolvedPdfUrl(blobUrl);
      } catch {
        if (!cancelled) setResolvedPdfUrl(proxyUrl); // network error — let pdf.js retry
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activePdfUrl, paper.id, paper.doi, pdfCache.isReady]);

  // Mark that we've completed checking sources for this paper
  useEffect(() => {
    if (!loadingApproved) {
      setHasCheckedSources(true);
    }
  }, [loadingApproved]);

  // Call onPdfLoaded when showing metadata view (no PDF loading needed)
  useEffect(() => {
    if (!showPdf) {
      // Metadata view loads instantly
      onPdfLoaded?.();
    }
  }, [showPdf, onPdfLoaded, paper.id]);

  // Call onNoPdf when we know there's no PDF available from any source
  // Only call after all checks are complete
  useEffect(() => {
    // Wait for all checks to complete
    if (isCheckingUpload || loadingApproved || !hasCheckedSources) return;

    // Check if there's truly no PDF from any source
    // Also treat a firstAvailablePdfUrl that has been marked "failed" as no PDF
    const hasNoPdf = !activePdfUrl && !uploadedPdfUrl && !primarySource &&
      (!firstAvailablePdfUrl || sourceStatuses[firstAvailablePdfUrl] === "failed");

    if (showPdf && hasNoPdf) {
      const timeoutId = setTimeout(() => {
        onNoPdf?.({
          title: paper.title,
          locations: paper.locations,
          id: paper.id,
        });
      }, 100);
      return () => clearTimeout(timeoutId);
    }
  }, [showPdf, hasCheckedSources, isCheckingUpload, loadingApproved, activePdfUrl, uploadedPdfUrl, primarySource, firstAvailablePdfUrl, sourceStatuses, paper.title, paper.locations, paper.id, onNoPdf]);

  const handleLoadSuccess = useCallback(() => {
    setIsLoading(false);
    trackEvent('pdf_loaded');
    // If we were testing a URL, mark it as working
    if (testingUrl) {
      setSourceStatuses((prev) => ({ ...prev, [testingUrl]: "working" }));
      setTestingUrl(null);
    }
  }, [testingUrl]);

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

  // Handle successful upload
  const handleUploadComplete = useCallback((newPdfUrl: string) => {
    clearNoPdfCache(paper.id);
    setUploadedPdfUrl(newPdfUrl);
    setActivePdfUrl(newPdfUrl);
    setIsLoading(true);
    setRetryCount((prev) => prev + 1);
  }, [paper.id]);

  // Expose uploadPdf to parent (via PdfViewerPool)
  useImperativeHandle(ref, () => ({
    async uploadPdf(file: File) {
      const pdfUrl = await pdfUpload.upload(file);
      if (!pdfUrl) throw new Error("Upload failed");
      handleUploadComplete(pdfUrl);
    },
  }), [pdfUpload.upload, handleUploadComplete]);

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
      <div className={`flex-1 min-h-0 bg-muted/20 ${showPdf ? 'overflow-hidden p-0' : 'overflow-y-auto p-4'}`}>
        <div className={`flex flex-col h-full ${showPdf ? 'w-full' : 'items-center max-w-4xl mx-auto'}`}>
          
          {/* Show metadata only when showPdf is false */}
          {!showPdf && (
          <div className="w-full mb-6 bg-background border border-border rounded-lg p-6 shadow-sm">
            {/* Header */}
            <div className="mb-4">
              <span className="text-sm font-medium text-muted-foreground">
                Paper Details
              </span>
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
                      paperTitle={paper.title}
                      onUploadComplete={handleUploadComplete}
                      compact
                      state={pdfUpload.state}
                      credits={pdfUpload.credits}
                      hasOwnUpload={pdfUpload.hasOwnUpload}
                      upload={pdfUpload.upload}
                      reset={pdfUpload.reset}
                      removeUpload={pdfUpload.removeUpload}
                      prepareUpload={pdfUpload.prepareUpload}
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
                                    extractDomain(location.landing_page_url || location.pdf_url) ||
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
                                      ? "bg-orange-100 text-blue-700 dark:bg-orange-900 dark:text-blue-300 hover:bg-orange-200 dark:hover:bg-orange-800"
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

                {/* References & Related Works */}
                {(paper.referenced_works?.length > 0 || paper.related_works?.length > 0) && (
                  <PaperReferencesSection
                    referencedWorks={paper.referenced_works}
                    relatedWorks={paper.related_works}
                    projectId={projectId}
                  />
                )}
              </div>
          </div>
          )}

          {/* PDF Viewer - only show if showPdf is true and we have a resolved PDF URL */}
          {showPdf && resolvedPdfUrl && (
            <AnnotatedPdfViewer
              key={`${paper.id}-${retryCount}`}
              pdfUrl={resolvedPdfUrl}
              workId={workId}
              projectId={projectId}
              onLoadSuccess={() => {
                setIsLoading(false);
                onPdfLoaded?.();
              }}
              onPageChange={onPageChange}
              initialPage={initialPage}
              projectPapers={projectPapers}
              projectName={projectName}
              onNoteSaved={onNoteSaved}
            />
          )}
        </div>
      </div>
    </div>
  );
});

export default PaperPdfViewer;
