"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { timeAgo } from "@/lib/time";
import { DBPaper } from "@/lib/papers";
import { usePDFCache } from "@/lib/pdfCache";
import * as pdfjsLib from "pdfjs-dist";
import {
  Maximize2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Zap,
  Quote,
  BookOpen,
  Home,
  Lock,
  Unlock,
  Users,
  FileText,
} from "lucide-react";
import { marked } from "marked";
import Link from "next/link";

// Set up PDF.js worker - use https and .mjs for ES module
if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
}

interface SwipeCardProps {
  paper: DBPaper;
  onDetail: () => void;
  fontScale?: number;
  loadPdf?: boolean; // If false, skip PDF loading (for background cards)
  onScrollLockChange?: (locked: boolean) => void; // Callback when scroll lock state changes
  abstractLabel?: string; // Override "Abstract" header text
  reelMode?: boolean; // When true, fills viewport edge-to-edge for reel view
}

export default function SwipeCard({
  paper,
  onDetail,
  loadPdf = true,
  fontScale = 1,
  onScrollLockChange,
  abstractLabel,
  reelMode,
}: SwipeCardProps) {
  // Helper functions for scaling
  const fs = (remSize: number) => `${remSize * fontScale}rem`;
  const sp = (pxSize: number) => `${pxSize * fontScale}px`;

  // Check if mobile on mount
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024); // lg breakpoint
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const [expanded, setExpanded] = useState(false);

  // Set expanded to true by default on mobile
  useEffect(() => {
    if (isMobile) {
      setExpanded(true);
    }
  }, [isMobile]);
  const [pdfExpanded, setPdfExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [fastFontEnabled, setFastFontEnabled] = useState(false);
  const pdfCache = usePDFCache();
  const [cacheReady, setCacheReady] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const pdfLoadingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null); // Desktop canvas
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile preview canvas
  const expandedCanvasRef = useRef<HTMLCanvasElement>(null); // Expanded PDF canvas
  const pdfDocRef = useRef<any>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [authorsExpanded, setAuthorsExpanded] = useState(false);

  // Sync cache ready state without triggering re-renders from pdfCache object changes
  useEffect(() => {
    if (pdfCache.isReady && !cacheReady) {
      setCacheReady(true);
    }
  }, [pdfCache.isReady, cacheReady]);

  // Reset pagination and authors when paper changes
  useEffect(() => {
    setCurrentPage(1);
    setTotalPages(1);
    pdfDocRef.current = null;
    setPdfError(false);
    setRetryCount(0);
    setAuthorsExpanded(false);

    // Skip PDF loading setup entirely if loadPdf is false
    if (!loadPdf) {
      pdfLoadingRef.current = false;
      setPdfLoading(false);
      return;
    }

    // Check if we have cached data to avoid showing loading state
    const checkCache = async () => {
      if (cacheReady) {
        const hasCachedData = await pdfCache.hasCache(paper.id);
        const shouldLoad = !hasCachedData;
        // Only update if state actually changes
        if (pdfLoadingRef.current !== shouldLoad) {
          pdfLoadingRef.current = shouldLoad;
          setPdfLoading(shouldLoad);
        }
      } else {
        // Only update if not already loading
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
      }
    };
    checkCache();
  }, [paper.id, cacheReady, loadPdf]);

  // Collect all available PDF URLs from various sources
  const allPdfUrls = useMemo(() => {
    const urls: string[] = [];

    // Best OA location
    if (paper.best_oa_location?.pdf_url) {
      urls.push(paper.best_oa_location.pdf_url);
    }

    // Open access URL
    if (paper.open_access?.oa_url && !urls.includes(paper.open_access.oa_url)) {
      urls.push(paper.open_access.oa_url);
    }

    // Primary location PDF
    if (
      paper.primary_location?.pdf_url &&
      !urls.includes(paper.primary_location.pdf_url)
    ) {
      urls.push(paper.primary_location.pdf_url);
    }

    // All other locations
    paper.locations?.forEach((loc) => {
      if (loc.pdf_url && !urls.includes(loc.pdf_url)) {
        urls.push(loc.pdf_url);
      }
    });

    return urls;
  }, [paper]);

  // Check if any PDF is available
  const hasPdfAvailable = allPdfUrls.length > 0;

  // Safe access to current PDF URL
  const currentPdfUrl = hasPdfAvailable
    ? allPdfUrls[retryCount % allPdfUrls.length]
    : null;

  // Render PDF page to canvas
  useEffect(() => {
    let cancelled = false;

    const renderPDF = async (
      targetCanvas: HTMLCanvasElement | null,
      pageNum: number,
    ) => {
      if (!targetCanvas) return;

      const context = targetCanvas.getContext("2d");
      if (!context) return;

      // Skip PDF loading if loadPdf is false (background cards) or no PDF available
      if (!loadPdf || !hasPdfAvailable) {
        if (pdfLoadingRef.current) {
          pdfLoadingRef.current = false;
          setPdfLoading(false);
        }
        return;
      }

      // Wait for cache to be ready
      if (!cacheReady) {
        return;
      }

      try {
        // Only update loading state if not already loading
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
        setPdfError(false);

        // Load PDF - use getOrFetch to prevent duplicate requests
        let pdf = pdfDocRef.current;
        if (!pdf) {
          // Get or fetch the PDF blob (automatically handles caching and deduplication)
          // We use the current URL index as part of the cache key to separate primary vs alternates

          if (!currentPdfUrl) {
            console.log("[SwipeCard] No PDF URL available, skipping fetch");
            setPdfLoading(false);
            pdfLoadingRef.current = false;
            return;
          }

          const urlIndex = retryCount % allPdfUrls.length;
          const cacheKey = `${paper.id}-source-${urlIndex}`;

          const blob = await pdfCache.getOrFetch(cacheKey, async () => {
            console.log(
              `[SwipeCard] Fetching PDF from source ${urlIndex + 1}/${allPdfUrls.length}: ${currentPdfUrl}`,
            );

            // Use PDF proxy to avoid CORS issues
            const proxyParams = new URLSearchParams({
              paperId: paper.id,
              pdfUrl: currentPdfUrl,
            });

            // Add DOI if available for Unpaywall fallback
            if (paper.doi) {
              proxyParams.append("doi", paper.doi);
            }

            const proxyUrl = `/api/pdf-proxy?${proxyParams.toString()}`;
            console.log(`[SwipeCard] Fetching PDF via proxy: ${proxyUrl}`);

            const response = await fetch(proxyUrl);

            if (!response.ok) {
              const errorText = await response
                .text()
                .catch(() => "Unknown error");
              throw new Error(
                `Failed to fetch PDF: ${response.status} ${errorText}`,
              );
            }

            const contentType = response.headers.get("content-type");
            if (contentType && !contentType.includes("application/pdf")) {
              console.warn(
                `[SwipeCard] Response is not a PDF (${contentType}), trying next alternate URL`,
              );
              throw new Error(`Not a PDF: ${contentType}`);
            }

            console.log(`[SwipeCard] PDF fetched successfully via proxy`);
            return await response.blob();
          });

          const pdfData = await blob.arrayBuffer();
          const loadingTask = pdfjsLib.getDocument({ data: pdfData });
          pdf = await loadingTask.promise;
          pdfDocRef.current = pdf;
          setTotalPages(pdf.numPages);
        }

        if (cancelled) return;

        // Get requested page
        const page = await pdf.getPage(pageNum);

        // Set canvas size for rendering with higher quality
        const scale = 1.5; // Higher scale for better quality
        const viewport = page.getViewport({ scale });

        targetCanvas.height = viewport.height;
        targetCanvas.width = viewport.width;

        // Render PDF page to canvas
        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        if (!cancelled && pdfLoadingRef.current) {
          pdfLoadingRef.current = false;
          setPdfLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Error rendering PDF:", error);
          setPdfError(true);
          if (pdfLoadingRef.current) {
            pdfLoadingRef.current = false;
            setPdfLoading(false);
          }
        }
      }
    };

    // Render to desktop canvas
    if (canvasRef.current) {
      renderPDF(canvasRef.current, currentPage);
    }

    // Render to mobile preview canvas
    if (mobileCanvasRef.current) {
      renderPDF(mobileCanvasRef.current, currentPage);
    }

    return () => {
      cancelled = true;
    };
  }, [
    paper.id,
    cacheReady,
    currentPage,
    loadPdf,
    pdfExpanded,
    retryCount,
    currentPdfUrl,
    hasPdfAvailable,
  ]);

  const handleCardClick = () => {
    if (!expanded) {
      setExpanded(true);
    }
  };

  const validAuthors =
    paper?.authorships?.filter((a) => a?.author?.display_name) || [];

  const authorsDisplay =
    validAuthors
      .map((authorship) => authorship.author.display_name)
      .slice(0, 3)
      .join(", ") +
    (validAuthors.length > 3 ? ` +${validAuthors.length - 3}` : "");

  // Check if paper is "NEW" (published within last year)
  const isNew = () => {
    if (!paper?.publication_date) return false;
    const publishedDate = new Date(paper.publication_date);
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    return publishedDate > oneYearAgo;
  };

  // Extract URLs from abstract
  const extractUrls = (text: string): string[] => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const matches = text.match(urlRegex);
    if (!matches) return [];

    // Clean URLs by removing trailing punctuation
    const cleanedUrls = matches.map((url) => {
      // Remove trailing commas, dots, semicolons, etc.
      return url.replace(/[.,;:!?)\]]+$/, "");
    });

    return Array.from(new Set(cleanedUrls));
  };

  const abstractUrls = extractUrls(paper.abstract);

  // Pagination handlers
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

  // Open full-screen PDF modal
  const handleExpandPDF = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPdfExpanded((p) => !p);
  };

  return (
    <>
      <div
        className={`w-full h-full bg-card overflow-hidden transition-all duration-300 ${
          reelMode
            ? ''
            : 'border border-border shadow-xl cursor-pointer'
        }`}
        onClick={reelMode ? undefined : handleCardClick}
        style={{
          borderRadius: reelMode ? 0 : sp(16),
        }}
      >
        {/* Title First */}
        <h2
          className={`font-bold leading-tight sticky top-0 bg-card z-10 p-2 md:px-6 md:py-3 lg:hidden ${loadPdf ? "text-lg sm:text-xl md:text-2xl" : "text-xl sm:text-2xl md:text-3xl"}`}
          style={{ marginBottom: sp(12) }}
        >
          {paper.title}
        </h2>
        {/* Mobile Layout - Vertical Stack with Scroll Container */}
        <div
          className="flex flex-col lg:hidden overflow-y-auto h-full transition-all duration-300"
          style={{
            WebkitOverflowScrolling: "touch",
          }}
        >
          {/* Content section with padding */}
          <div
            className={loadPdf ? "p-4 md:px-6 md:py-5" : "p-6 md:px-8 md:py-7"}
            style={{ position: "relative" }}
          >
            {/* Top Category - on its own line */}
            {paper.primary_topic?.display_name && (
              <Link
                href={`/topic/${paper.primary_topic.id?.replace("https://openalex.org/", "") || ""}`}
                onClick={(e) => e.stopPropagation()}
                className={`inline-block font-semibold text-primary hover:underline mb-2 ${loadPdf ? "text-sm" : "text-base"}`}
              >
                {paper.primary_topic.display_name}
              </Link>
            )}

            {/* Citations Count - below category */}
            {paper.cited_by_count !== undefined && (
              <div
                className={`flex items-center gap-1 text-amber-600 dark:text-amber-500 font-medium mb-4 ${loadPdf ? "text-sm" : "text-base"}`}
              >
                <Quote
                  size={loadPdf ? 14 : 16}
                  className="text-amber-600 dark:text-amber-500"
                />
                <span>{paper.cited_by_count} citations</span>
              </div>
            )}

            {/* Metadata row - badges */}
            <div
              className="flex items-center flex-wrap text-muted-foreground text-xs sm:text-sm"
              style={{
                gap: sp(8),
                marginBottom: sp(12),
                lineHeight: 1.4,
              }}
            >
              {isNew() && (
                <span className="bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded font-medium">
                  NEW
                </span>
              )}
              {/* Open Access badge */}
              {paper.open_access?.is_oa ? (
                <span
                  className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                    paper.open_access.oa_status === "gold"
                      ? "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                      : paper.open_access.oa_status === "green"
                        ? "bg-green-500/10 text-green-700 dark:text-green-400"
                        : paper.open_access.oa_status === "hybrid"
                          ? "bg-orange-500/10 text-orange-700 dark:text-orange-400"
                          : paper.open_access.oa_status === "bronze"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            : paper.open_access.oa_status === "diamond"
                              ? "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                              : "bg-green-500/10 text-green-700 dark:text-green-400"
                  }`}
                >
                  <Unlock size={12} />
                  <span>Open Access</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 bg-gray-500/10 text-gray-600 dark:text-gray-400 px-2 py-0.5 rounded font-medium">
                  <Lock size={12} />
                  <span>Closed</span>
                </span>
              )}
              <span>•</span>
              <span>{totalPages}p</span>
              <span>•</span>
              <span>{timeAgo(paper.publication_date)}</span>
            </div>

            {/* Publisher and Source badges */}
            <div
              className="flex items-center flex-wrap text-muted-foreground text-xs"
              style={{
                gap: sp(8),
                marginBottom: sp(12),
                lineHeight: 1.4,
              }}
            >
              {/* Publisher badge */}
              {paper.primary_location?.source?.host_organization && (
                <div className="flex items-center gap-1 bg-slate-500/10 text-slate-700 dark:text-slate-400 px-2 py-0.5 rounded">
                  <Home size={12} />
                  <span
                    className="font-medium truncate"
                    title={paper.primary_location?.source?.host_organization}
                    style={{ maxWidth: sp(150) }}
                  >
                    {paper.primary_location?.source?.host_organization}
                  </span>
                </div>
              )}
              {/* Source/Venue badge */}
              {paper.primary_location?.source?.display_name && (
                <div className="flex items-center gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded">
                  <BookOpen size={12} />
                  <span
                    className="font-medium truncate"
                    title={paper.primary_location?.source?.display_name}
                    style={{ maxWidth: sp(120) }}
                  >
                    {paper.primary_location?.source?.display_name}
                  </span>
                </div>
              )}
            </div>

            {/* Action buttons - Publisher and PDF links */}
            <div className="flex flex-wrap gap-2 mb-4">
              {paper.primary_location?.landing_page_url && (
                <a
                  href={paper.primary_location.landing_page_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-medium rounded-md hover:bg-primary/90 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Publisher Page
                </a>
              )}
              {paper.doi && (
                <a
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-secondary text-secondary-foreground text-xs font-medium rounded-md hover:bg-secondary/80 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  DOI
                </a>
              )}
              {paper.best_oa_location?.pdf_url && (
                <a
                  href={paper.best_oa_location.pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-500/10 text-green-700 dark:text-green-400 text-xs font-medium rounded-md hover:bg-green-500/20 transition-colors"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Open Access PDF
                </a>
              )}
            </div>

            {/* Topic tags */}
            {/* <div
              className="flex flex-wrap"
              style={{ gap: sp(8), marginBottom: sp(16) }}
            >
              {paper.categories.slice(0, 5).map((cat) => (
                <span
                  key={cat}
                  className="bg-secondary text-secondary-foreground rounded-full"
                  style={{ padding: `${sp(3)} ${sp(10)}`, fontSize: fs(0.7) }}
                >
                  {cat}
                </span>
              ))}
            </div> */}

            {/* TL;DR Block - TODO */}
            {/* <div style={{ marginBottom: sp(16) }}>
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1"
                style={{ fontSize: fs(0.8), marginBottom: sp(8) }}
              >
                <span>💡</span> TL;DR
              </h3>
              <p
                className="text-muted-foreground italic"
                style={{ fontSize: fs(0.875), lineHeight: 1.5 }}
              >
                TODO: Summary placeholder
              </p>
            </div> */}

            {/* Abstract */}
            <div style={{ marginBottom: sp(16) }}>
              <div
                className="flex items-center justify-between"
                style={{ marginBottom: sp(8) }}
              >
                <h3 className="font-semibold text-muted-foreground flex items-center gap-1 text-sm sm:text-base">
                  {abstractLabel || "Abstract"}
                </h3>
                <label
                  className="flex items-center gap-2 cursor-pointer select-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFastFontEnabled(!fastFontEnabled);
                  }}
                >
                  <span className="text-xs text-muted-foreground">
                    Fast-Font
                  </span>
                  <div className="relative inline-block w-11 h-6">
                    <div
                      className={`w-full h-full rounded-full transition-colors ${
                        fastFontEnabled
                          ? "bg-slate-400 dark:bg-slate-500"
                          : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    ></div>
                    <div
                      className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white dark:bg-slate-100 rounded-full shadow-sm transition-transform ${
                        fastFontEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    ></div>
                  </div>
                </label>
              </div>
              <div
                className={`text-foreground leading-relaxed markdown-content text-justify ${loadPdf ? "text-sm sm:text-base md:text-lg" : "text-base sm:text-lg md:text-xl"}`}
                style={{
                  lineHeight: 1.7,
                  fontFamily: fastFontEnabled
                    ? "'Fast-Font', sans-serif"
                    : "inherit",
                  fontFeatureSettings: fastFontEnabled ? "'calt' 1" : "normal",
                  textAlign: "justify",
                  hyphens: "auto",
                }}
                dangerouslySetInnerHTML={{
                  __html: marked.parse(paper.abstract, {
                    breaks: true,
                    gfm: true,
                  }) as string,
                }}
              />

              {/* Links from abstract */}
              {abstractUrls.length > 0 && (
                <div style={{ marginTop: sp(12) }}>
                  <div className="flex flex-wrap gap-2">
                    {abstractUrls.map((url, index) => (
                      <a
                        key={index}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors text-sm font-medium"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="truncate max-w-[200px]">
                          {url.length > 40 ? url.substring(0, 40) + "..." : url}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PDF Preview - Full Width (hidden when loadPdf is off) */}
            {loadPdf &&
              (!hasPdfAvailable ? (
                <div
                  className="bg-muted relative w-full overflow-hidden border border-border flex flex-col items-center justify-center p-6 text-center"
                  style={{
                    height: sp(300),
                    marginBottom: sp(12),
                    marginLeft: sp(-16),
                    marginRight: sp(-16),
                    width: `calc(100% + ${sp(32)})`,
                  }}
                >
                  {/* Blurred Background Image */}
                  <div
                    className="absolute inset-0 z-0"
                    style={{
                      backgroundImage: "url(/generic_paper_bg.png)",
                      backgroundSize: "cover",
                      backgroundPosition: "top center",
                      filter: "blur(4px)",
                      opacity: 0.6,
                    }}
                  />
                  <div className="absolute inset-0 bg-white/40 dark:bg-black/40 z-0" />

                  <div className="flex flex-col items-center gap-3 relative z-10 glass-panel p-6 rounded-xl border border-white/20 shadow-lg backdrop-blur-md">
                    <div className="bg-muted-foreground/10 p-2 rounded-full">
                      <Lock className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <h3 className="font-semibold text-foreground">
                      No PDF Available
                    </h3>
                    <p className="text-sm text-muted-foreground max-w-[240px]">
                      This paper doesn&apos;t have an open access PDF.
                    </p>
                    <div className="flex flex-col gap-2 mt-2 w-full">
                      {paper.primary_location?.landing_page_url && (
                        <a
                          href={paper.primary_location.landing_page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-1 shadow-sm"
                        >
                          <span>View on Publisher Site</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {paper.doi && (
                        <a
                          href={`https://doi.org/${paper.doi}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-white/50 dark:bg-black/50 hover:bg-white/70 dark:hover:bg-black/70 text-foreground text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1 border border-border/50"
                        >
                          <span>View via DOI</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ) : pdfError ? (
                <div
                  className="bg-muted relative w-full overflow-hidden border border-border flex flex-col items-center justify-center p-6 text-center"
                  style={{
                    height: sp(300),
                    marginBottom: sp(12),
                    marginLeft: sp(-16),
                    marginRight: sp(-16),
                    width: `calc(100% + ${sp(32)})`,
                  }}
                >
                  {/* Blurred Background Image */}
                  <div
                    className="absolute inset-0 z-0"
                    style={{
                      backgroundImage: "url(/generic_paper_bg.png)",
                      backgroundSize: "cover",
                      backgroundPosition: "top center",
                      filter: "blur(4px)",
                      opacity: 0.6,
                    }}
                  />
                  <div className="absolute inset-0 bg-white/40 dark:bg-black/40 z-0" />

                  <div className="flex flex-col items-center gap-3 relative z-10 glass-panel p-6 rounded-xl border border-white/20 shadow-lg backdrop-blur-md">
                    <div className="bg-destructive/10 p-2 rounded-full">
                      <Zap className="w-6 h-6 text-destructive" />
                    </div>
                    <h3 className="font-semibold text-foreground">
                      Publisher blocked this PDF preview
                    </h3>
                    <p className="text-sm text-muted-foreground max-w-[240px]">
                      You can still view the PDF directly.
                    </p>
                    <div className="flex flex-col gap-2 mt-2 w-full">
                      {currentPdfUrl && (
                        <a
                          href={currentPdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-1 shadow-sm"
                        >
                          <span>Open PDF</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {paper.primary_location?.landing_page_url && (
                        <a
                          href={paper.primary_location.landing_page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-white/50 dark:bg-black/50 hover:bg-white/70 dark:hover:bg-black/70 text-foreground text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1 border border-border/50"
                        >
                          <span>View on Publisher Site</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <a
                      href="/help/pdf-blocking"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-muted-foreground hover:text-foreground underline mt-1"
                    >
                      Why do publishers block this?
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  className="bg-muted relative w-full overflow-hidden border border-border"
                  style={{
                    height: !pdfExpanded ? "auto" : sp(400),
                    marginBottom: sp(12),
                    marginLeft: sp(-16),
                    marginRight: sp(-16),
                    width: `calc(100% + ${sp(32)})`,
                  }}
                >
                  {pdfLoading && (
                    <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 animate-pulse min-h-[300px]">
                      {/* Dark overlay to reduce focus */}
                      <div className="absolute inset-0 bg-black/20 dark:bg-black/40"></div>
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 z-10">
                        <div className="w-10 h-10 border-4 border-slate-300 dark:border-slate-600 border-t-indigo-600 rounded-full animate-spin"></div>
                        <p
                          className="text-slate-600 dark:text-slate-400 text-center font-medium"
                          style={{ fontSize: fs(0.875) }}
                        >
                          Loading preview...
                        </p>
                      </div>
                      {/* Skeleton pattern */}
                      <div className="absolute inset-0 p-6 flex flex-col gap-2 opacity-10">
                        <div className="h-3 bg-slate-300 dark:bg-slate-600 rounded w-3/4"></div>
                        <div className="h-3 bg-slate-300 dark:bg-slate-600 rounded w-full"></div>
                        <div className="h-3 bg-slate-300 dark:bg-slate-600 rounded w-5/6"></div>
                        <div className="h-3 bg-slate-300 dark:bg-slate-600 rounded w-full"></div>
                        <div className="h-3 bg-slate-300 dark:bg-slate-600 rounded w-2/3"></div>
                      </div>
                    </div>
                  )}
                  <canvas
                    ref={mobileCanvasRef}
                    className={`pdf-canvas ${pdfLoading ? "hidden" : "block animate-fadeIn"}`}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />

                  {/* Expand Button - Top Right */}
                  <button
                    onClick={handleExpandPDF}
                    className="absolute top-2 right-2 flex items-center justify-center w-9 h-9 rounded-full bg-white/90 dark:bg-black/70 hover:bg-white dark:hover:bg-black/90 backdrop-blur-sm transition-all shadow-lg"
                  >
                    <Maximize2 className="h-4 w-4 text-gray-900 dark:text-gray-100" />
                  </button>

                  {/* Pagination Controls - Mobile */}
                  {totalPages > 1 && !pdfLoading && (
                    <>
                      {/* Previous Page Button */}
                      {currentPage > 1 && (
                        <button
                          onClick={handlePrevPage}
                          className="absolute left-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-10 h-10 rounded-full bg-white/90 dark:bg-black/70 hover:bg-white dark:hover:bg-black/90 backdrop-blur-sm transition-all shadow-lg"
                        >
                          <ChevronLeft className="h-5 w-5 text-gray-900 dark:text-gray-100" />
                        </button>
                      )}

                      {/* Next Page Button */}
                      {currentPage < totalPages && (
                        <button
                          onClick={handleNextPage}
                          className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center justify-center w-10 h-10 rounded-full bg-white/90 dark:bg-black/70 hover:bg-white dark:hover:bg-black/90 backdrop-blur-sm transition-all shadow-lg"
                        >
                          <ChevronRight className="h-5 w-5 text-gray-900 dark:text-gray-100" />
                        </button>
                      )}

                      {/* Page Counter */}
                      <div className="absolute bottom-1 left-1/2 -translate-x-1/2">
                        <div className="bg-white/90 backdrop-blur-sm rounded-full px-2 py-0.5 shadow-lg">
                          <span className="text-xs font-medium text-gray-900 dark:text-gray-100">
                            {currentPage} / {totalPages}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}

            {/* Authors */}
            <div style={{ marginBottom: sp(16) }}>
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1 text-xs sm:text-sm"
                style={{ marginBottom: sp(6) }}
              >
                <Users size={14} /> Authors ({validAuthors.length})
              </h3>
              {!authorsExpanded ? (
                <p
                  className="text-foreground text-xs sm:text-sm"
                  style={{ lineHeight: 1.4 }}
                >
                  {validAuthors.slice(0, 3).map((a, idx) => (
                    <span key={a.author.id || idx}>
                      <Link
                        href={`/author/${a.author.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-primary hover:underline"
                      >
                        {a.author.display_name}
                      </Link>
                      {idx < Math.min(2, validAuthors.length - 1) ? ", " : ""}
                    </span>
                  ))}
                  {validAuthors.length > 3 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setAuthorsExpanded(true);
                      }}
                      className="ml-1 text-primary hover:underline font-medium"
                    >
                      +{validAuthors.length - 3} more
                    </button>
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {validAuthors.map((authorship, idx) => (
                    <div key={idx} className="text-xs sm:text-sm">
                      <Link
                        href={`/author/${authorship.author.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-foreground font-medium hover:text-primary hover:underline"
                      >
                        {authorship.author.display_name}
                      </Link>
                      {authorship.author.orcid && (
                        <a
                          href={authorship.author.orcid}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-1 text-primary hover:underline text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          ORCID
                        </a>
                      )}
                      {authorship.institutions &&
                        authorship.institutions.length > 0 && (
                          <span className="text-muted-foreground ml-1 text-xs">
                            (
                            {authorship.institutions
                              .map((i) => i.display_name)
                              .join(", ")}
                            )
                          </span>
                        )}
                    </div>
                  ))}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthorsExpanded(false);
                    }}
                    className="text-xs text-primary hover:underline"
                  >
                    Show less
                  </button>
                </div>
              )}
            </div>

            {/* Additional Metadata */}
            <div
              className="bg-secondary/30 rounded-lg"
              style={{ padding: sp(12), marginBottom: sp(12) }}
            >
              <div className="space-y-1 text-xs sm:text-sm">
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground font-medium">
                    Published:
                  </span>
                  <span className="text-foreground">
                    {new Date(paper.publication_date).toLocaleDateString(
                      "en-US",
                      {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      },
                    )}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground font-medium flex-shrink-0">
                    Categories:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {paper.topics?.map((topic, idx) => (
                      <Link
                        key={topic.id || idx}
                        href={`/topic/${topic.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:underline"
                      >
                        {topic.display_name}
                        {idx < (paper.topics?.length || 0) - 1 ? "," : ""}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Layout - Metadata-first with side thumbnail */}
        <div className="hidden lg:flex h-full overflow-hidden">
          {/* Left Side - PDF Preview with Pagination (hidden when loadPdf is off) */}
          {loadPdf && (
            <div
              className="flex-shrink-0 w-1/2 flex flex-col lg:h-full hover:bg-muted/50 transition-colors rounded-lg"
              style={{ marginRight: sp(24) }}
            >
              {!hasPdfAvailable ? (
                <div
                  className="relative rounded-lg overflow-hidden border border-border flex-1 bg-muted flex flex-col items-center justify-center p-6 text-center"
                  style={{
                    minHeight: sp(400),
                    marginBottom: sp(0),
                  }}
                >
                  {/* Blurred Background Image */}
                  <div
                    className="absolute inset-0 z-0"
                    style={{
                      backgroundImage: "url(/generic_paper_bg.png)",
                      backgroundSize: "cover",
                      backgroundPosition: "top center",
                      filter: "blur(4px)",
                      opacity: 0.6,
                    }}
                  />
                  <div className="absolute inset-0 bg-white/40 dark:bg-black/40 z-0" />

                  <div className="flex flex-col items-center gap-3 max-w-[280px] relative z-10 glass-panel p-6 rounded-xl border border-white/20 shadow-lg backdrop-blur-md">
                    <div className="bg-muted-foreground/10 p-2 rounded-full">
                      <Lock className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <h3 className="font-semibold text-foreground">
                      No PDF Available
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      This paper doesn&apos;t have an open access PDF.
                    </p>
                    <div className="flex flex-col gap-2 mt-2 w-full">
                      {paper.primary_location?.landing_page_url && (
                        <a
                          href={paper.primary_location.landing_page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-1 shadow-sm"
                        >
                          <span>View on Publisher Site</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {paper.doi && (
                        <a
                          href={`https://doi.org/${paper.doi}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-white/50 dark:bg-black/50 hover:bg-white/70 dark:hover:bg-black/70 text-foreground text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1 border border-border/50"
                        >
                          <span>View via DOI</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ) : pdfError ? (
                <div
                  className="relative rounded-lg overflow-hidden border border-border flex-1 bg-muted flex flex-col items-center justify-center p-6 text-center"
                  style={{
                    minHeight: sp(400),
                    marginBottom: sp(0),
                  }}
                >
                  {/* Blurred Background Image */}
                  <div
                    className="absolute inset-0 z-0"
                    style={{
                      backgroundImage: "url(/generic_paper_bg.png)",
                      backgroundSize: "cover",
                      backgroundPosition: "top center",
                      filter: "blur(4px)",
                      opacity: 0.6,
                    }}
                  />
                  <div className="absolute inset-0 bg-white/40 dark:bg-black/40 z-0" />

                  <div className="flex flex-col items-center gap-3 max-w-[280px] relative z-10 glass-panel p-6 rounded-xl border border-white/20 shadow-lg backdrop-blur-md">
                    <div className="bg-destructive/10 p-2 rounded-full">
                      <Zap className="w-6 h-6 text-destructive" />
                    </div>
                    <h3 className="font-semibold text-foreground">
                      Publisher blocked this PDF preview
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      You can still view the PDF directly.
                    </p>
                    <div className="flex flex-col gap-2 mt-2 w-full">
                      {currentPdfUrl && (
                        <a
                          href={currentPdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-md hover:bg-primary/90 transition-colors flex items-center justify-center gap-1 shadow-sm"
                        >
                          <span>Open PDF</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      {paper.primary_location?.landing_page_url && (
                        <a
                          href={paper.primary_location.landing_page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-full px-4 py-2 bg-white/50 dark:bg-black/50 hover:bg-white/70 dark:hover:bg-black/70 text-foreground text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-1 border border-border/50"
                        >
                          <span>View on Publisher Site</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    <a
                      href="/help/pdf-blocking"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-muted-foreground hover:text-foreground underline mt-1"
                    >
                      Why do publishers block this?
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  className="relative rounded-lg overflow-hidden border border-border flex-1"
                  style={{
                    minHeight: sp(400),
                    marginBottom: sp(0),
                  }}
                >
                  {pdfLoading && (
                    <div className="absolute inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 animate-pulse">
                      {/* Dark overlay to reduce focus */}
                      <div className="absolute inset-0 bg-black/20 dark:bg-black/40"></div>
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 z-10">
                        <div className="w-12 h-12 border-4 border-slate-300 dark:border-slate-600 border-t-indigo-600 rounded-full animate-spin"></div>
                        <p
                          className="text-slate-600 dark:text-slate-400 text-center font-medium"
                          style={{ fontSize: fs(0.875) }}
                        >
                          Loading paper preview...
                        </p>
                      </div>
                      {/* Skeleton lines */}
                      <div className="absolute inset-0 p-8 flex flex-col gap-3 opacity-10">
                        <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded w-3/4"></div>
                        <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded w-full"></div>
                        <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded w-5/6"></div>
                        <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded w-full"></div>
                        <div className="h-4 bg-slate-300 dark:bg-slate-600 rounded w-2/3"></div>
                      </div>
                    </div>
                  )}
                  <canvas
                    ref={canvasRef}
                    className={`pdf-canvas ${pdfLoading ? "hidden" : "block animate-fadeIn"}`}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                    }}
                  />

                  {/* Pagination Controls - Desktop */}
                  {totalPages > 1 && !pdfLoading && (
                    <>
                      {/* Previous Page Button */}
                      {currentPage > 1 && (
                        <button
                          onClick={handlePrevPage}
                          className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 dark:bg-black/70 hover:bg-white dark:hover:bg-black/90 backdrop-blur-sm transition-all shadow-lg"
                        >
                          <ChevronLeft className="h-4 w-4 text-gray-900 dark:text-gray-100" />
                        </button>
                      )}

                      {/* Next Page Button */}
                      {currentPage < totalPages && (
                        <button
                          onClick={handleNextPage}
                          className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-8 h-8 rounded-full bg-white/90 dark:bg-black/70 hover:bg-white dark:hover:bg-black/90 backdrop-blur-sm transition-all shadow-lg"
                        >
                          <ChevronRight className="h-4 w-4 text-gray-900 dark:text-gray-100" />
                        </button>
                      )}

                      {/* Page Counter */}
                      <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                        <div className="bg-white/90 backdrop-blur-sm rounded-full px-2 py-1 shadow-lg">
                          <span className="text-xs font-medium text-gray-900 dark:text-gray-100">
                            {currentPage} / {totalPages}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Right Side - Metadata Content */}
          <div
            className={`overflow-y-auto flex flex-col hover:bg-muted/30 transition-colors rounded-lg ${loadPdf ? "w-1/2 p-4 xl:p-6" : "flex-1 p-6"}`}
          >
            {/* Title First */}
            <h2
              className={`font-bold leading-tight ${loadPdf ? "text-lg xl:text-xl 2xl:text-2xl" : "text-2xl xl:text-3xl 2xl:text-4xl"}`}
              style={{ marginBottom: sp(8) }}
            >
              {paper.title}
            </h2>

            {/* Category - below title */}
            {paper.primary_topic?.display_name && (
              <Link
                href={`/topic/${paper.primary_topic.id?.replace("https://openalex.org/", "") || ""}`}
                onClick={(e) => e.stopPropagation()}
                className={`inline-block font-semibold text-primary hover:underline mb-2 ${loadPdf ? "text-sm" : "text-base"}`}
              >
                {paper.primary_topic.display_name}
              </Link>
            )}

            {/* Citations Count - below category */}
            {paper.cited_by_count !== undefined && (
              <div
                className={`flex items-center gap-1.5 text-amber-600 dark:text-amber-500 font-medium mb-4 ${loadPdf ? "text-sm" : "text-base"}`}
              >
                <Quote
                  size={loadPdf ? 14 : 18}
                  className="text-amber-600 dark:text-amber-500"
                />
                <span>{paper.cited_by_count} citations</span>
              </div>
            )}

            {/* Metadata badges row */}
            <div
              className="flex items-center flex-wrap text-muted-foreground text-sm"
              style={{
                gap: sp(8),
                marginBottom: sp(16),
                lineHeight: 1.4,
              }}
            >
              {isNew() && (
                <span className="bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded font-medium">
                  NEW
                </span>
              )}
              {/* Open Access badge */}
              {paper.open_access?.is_oa ? (
                <span
                  className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                    paper.open_access.oa_status === "gold"
                      ? "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
                      : paper.open_access.oa_status === "green"
                        ? "bg-green-500/10 text-green-700 dark:text-green-400"
                        : paper.open_access.oa_status === "hybrid"
                          ? "bg-orange-500/10 text-orange-700 dark:text-orange-400"
                          : paper.open_access.oa_status === "bronze"
                            ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                            : paper.open_access.oa_status === "diamond"
                              ? "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                              : "bg-green-500/10 text-green-700 dark:text-green-400"
                  }`}
                >
                  <Unlock size={12} />
                  <span>Open Access</span>
                </span>
              ) : (
                <span className="flex items-center gap-1 bg-gray-500/10 text-gray-600 dark:text-gray-400 px-2 py-0.5 rounded font-medium">
                  <Lock size={12} />
                  <span>Closed</span>
                </span>
              )}
              <span>•</span>
              <span>{totalPages}p</span>
              <span>•</span>
              <span>{timeAgo(paper.publication_date)}</span>
            </div>

            {/* Publisher and Source badges */}
            <div
              className="flex items-center flex-wrap text-muted-foreground text-xs"
              style={{
                gap: sp(8),
                marginBottom: sp(16),
                lineHeight: 1.4,
              }}
            >
              {/* Publisher badge */}
              {paper.primary_location?.source?.host_organization && (
                <div className="flex items-center gap-1 bg-slate-500/10 text-slate-700 dark:text-slate-400 px-2 py-0.5 rounded">
                  <Home size={12} />
                  <span
                    className="font-medium truncate"
                    title={paper.primary_location?.source?.host_organization}
                    style={{ maxWidth: sp(200) }}
                  >
                    {paper.primary_location?.source?.host_organization}
                  </span>
                </div>
              )}
              {/* Source/Venue badge */}
              {paper.primary_location?.source?.display_name && (
                <div className="flex items-center gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded">
                  <BookOpen size={12} />
                  <span
                    className="font-medium truncate"
                    title={paper.primary_location?.source?.display_name}
                    style={{ maxWidth: sp(150) }}
                  >
                    {paper.primary_location?.source?.display_name}
                  </span>
                </div>
              )}
            </div>

            {/* Action buttons - Publisher and PDF links */}
            <div className="flex flex-wrap gap-2 mb-4">
              {paper.primary_location?.landing_page_url && (
                <a
                  href={paper.primary_location.landing_page_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-medium rounded-md hover:bg-primary/90 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Publisher Page
                </a>
              )}
              {paper.doi && (
                <a
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-secondary text-secondary-foreground text-xs font-medium rounded-md hover:bg-secondary/80 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  DOI
                </a>
              )}
              {paper.best_oa_location?.pdf_url && (
                <a
                  href={paper.best_oa_location.pdf_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-500/10 text-green-700 dark:text-green-400 text-xs font-medium rounded-md hover:bg-green-500/20 transition-colors"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Open Access PDF
                </a>
              )}
            </div>

            {/* Abstract */}
            <div className="flex-1" style={{ marginBottom: sp(16) }}>
              <div
                className="flex items-center justify-between"
                style={{ marginBottom: sp(8) }}
              >
                <h3 className="font-semibold text-muted-foreground flex items-center gap-1 text-base">
                  {abstractLabel || "Abstract"}
                </h3>
                <label
                  className="flex items-center gap-2 cursor-pointer select-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFastFontEnabled(!fastFontEnabled);
                  }}
                >
                  <span className="text-xs text-muted-foreground">
                    Fast-Font
                  </span>
                  <div className="relative inline-block w-11 h-6">
                    <div
                      className={`w-full h-full rounded-full transition-colors ${
                        fastFontEnabled
                          ? "bg-slate-400 dark:bg-slate-500"
                          : "bg-slate-200 dark:bg-slate-700"
                      }`}
                    ></div>
                    <div
                      className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white dark:bg-slate-100 rounded-full shadow-sm transition-transform ${
                        fastFontEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    ></div>
                  </div>
                </label>
              </div>
              <div
                className={`text-foreground leading-relaxed markdown-content text-justify ${loadPdf ? "text-base xl:text-lg" : "text-lg xl:text-xl 2xl:text-2xl"}`}
                style={{
                  lineHeight: 1.7,
                  fontFamily: fastFontEnabled
                    ? "'Fast-Font', sans-serif"
                    : "inherit",
                  fontFeatureSettings: fastFontEnabled ? "'calt' 1" : "normal",
                  textAlign: "justify",
                  hyphens: "auto",
                }}
                dangerouslySetInnerHTML={{
                  __html: marked.parse(paper.abstract, {
                    breaks: true,
                    gfm: true,
                  }) as string,
                }}
              />

              {/* Links from abstract */}
              {abstractUrls.length > 0 && (
                <div style={{ marginTop: sp(12) }}>
                  <div className="flex flex-wrap gap-2">
                    {abstractUrls.map((url, index) => (
                      <a
                        key={index}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors text-sm font-medium"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="truncate max-w-[200px]">
                          {url.length > 40 ? url.substring(0, 40) + "..." : url}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Authors */}
            <div style={{ marginBottom: sp(16) }}>
              <h3
                className="font-semibold text-muted-foreground flex items-center gap-1 text-xs sm:text-sm"
                style={{ marginBottom: sp(6) }}
              >
                <Users size={14} /> Authors ({validAuthors.length})
              </h3>
              {!authorsExpanded ? (
                <p
                  className="text-foreground text-xs sm:text-sm"
                  style={{ lineHeight: 1.4 }}
                >
                  {validAuthors.slice(0, 3).map((a, idx) => (
                    <span key={a.author.id || idx}>
                      <Link
                        href={`/author/${a.author.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-primary hover:underline"
                      >
                        {a.author.display_name}
                      </Link>
                      {idx < Math.min(2, validAuthors.length - 1) ? ", " : ""}
                    </span>
                  ))}
                  {validAuthors.length > 3 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setAuthorsExpanded(true);
                      }}
                      className="ml-1 text-primary hover:underline font-medium"
                    >
                      +{validAuthors.length - 3} more
                    </button>
                  )}
                </p>
              ) : (
                <div className="space-y-2">
                  {validAuthors.map((authorship, idx) => (
                    <div key={idx} className="text-xs sm:text-sm">
                      <Link
                        href={`/author/${authorship.author.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-foreground font-medium hover:text-primary hover:underline"
                      >
                        {authorship.author.display_name}
                      </Link>
                      {authorship.author.orcid && (
                        <a
                          href={authorship.author.orcid}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-1 text-primary hover:underline text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          ORCID
                        </a>
                      )}
                      {authorship.institutions &&
                        authorship.institutions.length > 0 && (
                          <span className="text-muted-foreground ml-1 text-xs">
                            (
                            {authorship.institutions
                              .map((i) => i.display_name)
                              .join(", ")}
                            )
                          </span>
                        )}
                    </div>
                  ))}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthorsExpanded(false);
                    }}
                    className="text-xs text-primary hover:underline"
                  >
                    Show less
                  </button>
                </div>
              )}
            </div>

            {/* Additional Metadata */}
            <div
              className="bg-secondary/30 rounded-lg"
              style={{ padding: sp(12), marginBottom: sp(12) }}
            >
              <div className="space-y-1 text-xs sm:text-sm">
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground font-medium">
                    Published:
                  </span>
                  <span className="text-foreground">
                    {new Date(paper.publication_date).toLocaleDateString(
                      "en-US",
                      {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      },
                    )}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-muted-foreground font-medium flex-shrink-0">
                    Categories:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {paper.topics?.map((topic, idx) => (
                      <Link
                        key={topic.id || idx}
                        href={`/topic/${topic.id?.replace("https://openalex.org/", "") || ""}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-primary hover:underline"
                      >
                        {topic.display_name}
                        {idx < (paper.topics?.length || 0) - 1 ? "," : ""}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
