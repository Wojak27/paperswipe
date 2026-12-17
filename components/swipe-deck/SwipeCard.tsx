"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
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
  Lock,
  Users,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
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

function SwipeCard({
  paper,
  onDetail,
  loadPdf = true,
  fontScale = 1,
  onScrollLockChange,
  abstractLabel,
  reelMode,
}: SwipeCardProps) {
  // Helper functions for scaling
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

  const pdfCache = usePDFCache();
  const pdfCacheRef = useRef(pdfCache);
  pdfCacheRef.current = pdfCache;
  const [cacheReady, setCacheReady] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const pdfLoadingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null); // Desktop canvas
  const mobileCanvasRef = useRef<HTMLCanvasElement>(null); // Mobile preview canvas
  const expandedCanvasRef = useRef<HTMLCanvasElement>(null); // Expanded PDF canvas
  const pdfDocRef = useRef<any>(null);
  const loadingTaskRef = useRef<any>(null);
  const backgroundCacheRef = useRef<Set<string>>(new Set());
  const renderedPageRef = useRef<string>("");  // tracks "paperId-page" to skip duplicate renders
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
    renderedPageRef.current = "";
    setPdfError(false);
    setRetryCount(0);
    setAuthorsExpanded(false);

    // Cancel any in-progress PDF.js loading task
    if (loadingTaskRef.current) {
      loadingTaskRef.current.destroy();
      loadingTaskRef.current = null;
    }

    // Skip PDF loading setup entirely if loadPdf is false
    if (!loadPdf) {
      pdfLoadingRef.current = false;
      setPdfLoading(false);
      return;
    }

    // Check if we have cached data to avoid showing loading state
    const checkCache = async () => {
      if (cacheReady) {
        const cacheKey = `${paper.id}-source-0`;
        const hasCachedData = await pdfCache.hasCache(cacheKey);
        const shouldLoad = !hasCachedData;
        if (pdfLoadingRef.current !== shouldLoad) {
          pdfLoadingRef.current = shouldLoad;
          setPdfLoading(shouldLoad);
        }
      } else {
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
      }
    };
    checkCache();
  }, [paper.id, cacheReady, loadPdf]);

  // Collect all available PDF URLs from various sources
  // Depend on specific fields to avoid re-running when unrelated paper fields change
  const bestOaPdf = paper.best_oa_location?.pdf_url;
  const oaUrl = paper.open_access?.oa_url;
  const primaryPdf = paper.primary_location?.pdf_url;
  const locationsKey = paper.locations?.map(l => l.pdf_url).filter(Boolean).join('|') ?? '';

  const allPdfUrls = useMemo(() => {
    const urls: string[] = [];

    if (bestOaPdf) urls.push(bestOaPdf);
    if (oaUrl && !urls.includes(oaUrl)) urls.push(oaUrl);
    if (primaryPdf && !urls.includes(primaryPdf)) urls.push(primaryPdf);

    locationsKey.split('|').forEach((url) => {
      if (url && !urls.includes(url)) urls.push(url);
    });

    return urls;
  }, [bestOaPdf, oaUrl, primaryPdf, locationsKey]);

  // Check if any PDF is available
  const hasPdfAvailable = allPdfUrls.length > 0;

  // Safe access to current PDF URL
  const currentPdfUrl = hasPdfAvailable
    ? allPdfUrls[retryCount % allPdfUrls.length]
    : null;

  // Build proxy URL for the current PDF source
  const proxyUrl = useMemo(() => {
    if (!currentPdfUrl) return null;
    const proxyParams = new URLSearchParams({
      paperId: paper.id,
      pdfUrl: currentPdfUrl,
    });
    if (paper.doi) {
      proxyParams.append("doi", paper.doi);
    }
    return `/api/pdf-proxy?${proxyParams.toString()}`;
  }, [paper.id, paper.doi, currentPdfUrl]);

  // Background cache: fetch full PDF for IndexedDB after page 1 renders via Range mode
  // Uses refs to avoid recreating this callback and re-triggering the PDF effect
  const queueBackgroundCache = useCallback((cacheKey: string, url: string) => {
    if (backgroundCacheRef.current.has(cacheKey)) return;
    backgroundCacheRef.current.add(cacheKey);

    setTimeout(async () => {
      try {
        const cache = pdfCacheRef.current;
        const alreadyCached = await cache.hasCache(cacheKey);
        if (alreadyCached) return;
        console.log(`[SwipeCard] Background caching full PDF: ${cacheKey}`);
        const response = await fetch(url);
        if (response.ok) {
          const contentType = response.headers.get("content-type");
          if (contentType && !contentType.includes("application/pdf")) return;
          const blob = await response.blob();
          await cache.setCache(cacheKey, blob);
          console.log(`[SwipeCard] Background cached: ${cacheKey} (${blob.size} bytes)`);
        }
      } catch (err) {
        console.warn(`[SwipeCard] Background cache failed for ${cacheKey}:`, err);
      }
    }, 3000);
  }, []);

  // Render PDF page to canvas — runs once per paper+page combination
  useEffect(() => {
    let cancelled = false;

    // Skip PDF loading if loadPdf is false (background cards) or no PDF available
    if (!loadPdf || !hasPdfAvailable) {
      if (pdfLoadingRef.current) {
        pdfLoadingRef.current = false;
        setPdfLoading(false);
      }
      return;
    }

    // Wait for cache to be ready
    if (!cacheReady) return;

    // Skip if we already rendered this exact paper+page
    const renderKey = `${paper.id}-${currentPage}-${retryCount}`;
    if (renderedPageRef.current === renderKey && pdfDocRef.current) return;

    const renderPDF = async () => {
      // Pick the right canvas (mobile or desktop)
      const targetCanvas = mobileCanvasRef.current || canvasRef.current;
      if (!targetCanvas) return;
      const context = targetCanvas.getContext("2d");
      if (!context) return;

      try {
        if (!pdfLoadingRef.current) {
          pdfLoadingRef.current = true;
          setPdfLoading(true);
        }
        setPdfError(false);

        let pdf = pdfDocRef.current;
        if (!pdf) {
          if (!currentPdfUrl || !proxyUrl) {
            console.log("[SwipeCard] No PDF URL available, skipping fetch");
            setPdfLoading(false);
            pdfLoadingRef.current = false;
            return;
          }

          const cache = pdfCacheRef.current;
          const urlIndex = retryCount % allPdfUrls.length;
          const cacheKey = `${paper.id}-source-${urlIndex}`;

          // Check IndexedDB cache first for instant loading
          const cachedBlob = await cache.getCache(cacheKey);

          if (cachedBlob) {
            console.log(`[SwipeCard] Loading PDF from cache: ${cacheKey}`);
            const pdfData = await cachedBlob.arrayBuffer();
            pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
          } else {
            // Load via URL with Range requests (page-by-page)
            console.log(`[SwipeCard] Loading PDF via Range mode from source ${urlIndex + 1}/${allPdfUrls.length}`);

            try {
              const loadingTask = pdfjsLib.getDocument({
                url: proxyUrl,
                disableAutoFetch: true,
                disableStream: false,
                isEvalSupported: false,
              });
              loadingTaskRef.current = loadingTask;
              pdf = await loadingTask.promise;
              loadingTaskRef.current = null;

              queueBackgroundCache(cacheKey, proxyUrl);
            } catch (urlError) {
              console.warn(`[SwipeCard] Range loading failed, falling back to blob:`, urlError);
              loadingTaskRef.current = null;

              const blob = await cache.getOrFetch(cacheKey, async () => {
                const response = await fetch(proxyUrl!);
                if (!response.ok) {
                  const errorText = await response.text().catch(() => "Unknown error");
                  throw new Error(`Failed to fetch PDF: ${response.status} ${errorText}`);
                }
                return await response.blob();
              });
              const pdfData = await blob.arrayBuffer();
              pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
            }
          }

          pdfDocRef.current = pdf;
          setTotalPages(pdf.numPages);
        }

        if (cancelled) return;

        const page = await pdf.getPage(currentPage);
        const scale = 1.5;
        const viewport = page.getViewport({ scale });

        targetCanvas.height = viewport.height;
        targetCanvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport }).promise;

        if (!cancelled) {
          renderedPageRef.current = renderKey;
          // Also render to the other canvas if it exists
          const otherCanvas = targetCanvas === mobileCanvasRef.current ? canvasRef.current : mobileCanvasRef.current;
          if (otherCanvas) {
            const otherCtx = otherCanvas.getContext("2d");
            if (otherCtx) {
              otherCanvas.height = viewport.height;
              otherCanvas.width = viewport.width;
              await page.render({ canvasContext: otherCtx, viewport: page.getViewport({ scale }) }).promise;
            }
          }
          if (pdfLoadingRef.current) {
            pdfLoadingRef.current = false;
            setPdfLoading(false);
          }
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

    renderPDF();

    return () => {
      cancelled = true;
      if (loadingTaskRef.current) {
        loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      }
    };
  }, [
    paper.id,
    cacheReady,
    currentPage,
    loadPdf,
    retryCount,
    currentPdfUrl,
    proxyUrl,
    hasPdfAvailable,
    allPdfUrls.length,
    queueBackgroundCache,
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

  const source = paper.primary_location?.source;
  const publisher = source?.host_organization;
  const resources = [
    { label: "Publisher", href: paper.primary_location?.landing_page_url },
    { label: "DOI", href: paper.doi?.startsWith("https://doi.org/") ? paper.doi : paper.doi && `https://doi.org/${paper.doi}` },
    { label: "Open access PDF", href: paper.best_oa_location?.pdf_url },
  ];
  const paperHeading = (
    <div className="mb-5 border-b pb-4">
      {paper.primary_topic?.display_name && (
        <Link
          href={`/topic/${paper.primary_topic.id?.replace("https://openalex.org/", "") || ""}`}
          onClick={e => e.stopPropagation()}
          className="mb-2 inline-block text-sm font-medium text-[#176b60] hover:underline dark:text-teal-300"
        >
          {paper.primary_topic.display_name}
        </Link>
      )}
      <h2 className={`break-words font-serif leading-tight tracking-tight ${loadPdf ? "text-2xl xl:text-3xl" : "text-3xl md:text-4xl"}`}>
        {paper.title}
      </h2>
      {authorsDisplay && <p className="mt-2 text-sm">{authorsDisplay}</p>}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {isNew() && <span className="font-medium text-[#176b60] dark:text-teal-300">New</span>}
        {paper.publication_date && <span>{timeAgo(paper.publication_date)}</span>}
        {paper.cited_by_count != null && <span>{paper.cited_by_count} {paper.cited_by_count === 1 ? "citation" : "citations"}</span>}
        {paper.open_access && <span title={paper.open_access.oa_status}>{paper.open_access.is_oa ? "Open access" : "Closed access"}</span>}
        {loadPdf && pdfDocRef.current && <span>{totalPages} pp.</span>}
      </p>
      {(source?.display_name || publisher) && (
        <p className="mt-1 break-words text-sm text-muted-foreground">
          {[source?.display_name, publisher?.startsWith("http") ? null : publisher].filter(Boolean).join(" · ")}
        </p>
      )}
      <div className="flex flex-wrap gap-x-5 text-sm font-medium text-[#176b60] dark:text-teal-300">
        {resources.map(({ label, href }) => href && (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer"
            onClick={e => e.stopPropagation()} className="mt-3 inline-flex items-center gap-1 hover:underline">
            {label} <ExternalLink size={13} />
          </a>
        ))}
      </div>
    </div>
  );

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
        {/* Keep the title and abstract in the same mobile scroll area. */}
        <div className="h-full overflow-y-auto lg:hidden">
          <div className="relative mx-auto max-w-2xl px-5 py-6 md:px-8">
            {paperHeading}
            {/* Abstract */}
            <div style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1 text-sm sm:text-base" style={{ marginBottom: sp(8) }}>
                {abstractLabel || "Abstract"}
              </h3>
              <div
                className={`text-foreground markdown-content max-w-[72ch] break-words ${loadPdf ? "text-sm sm:text-base md:text-lg" : "text-base sm:text-lg md:text-xl"}`}
                style={{
                  lineHeight: 1.7,
                  hyphens: "auto",
                }}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[rehypeKatex]}
                >
                  {paper.abstract}
                </ReactMarkdown>
              </div>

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
                    <div className="w-full bg-white dark:bg-slate-900 overflow-hidden" style={{ aspectRatio: "8.5/11" }}>
                      {/* Shimmer overlay */}
                      <div
                        className="absolute inset-0 z-10 pointer-events-none"
                        style={{
                          background: "linear-gradient(90deg, transparent 0%, rgba(148,163,184,0.1) 50%, transparent 100%)",
                          backgroundSize: "200% 100%",
                          animation: "shimmer 1.8s ease-in-out infinite",
                        }}
                      />
                      {/* Paper skeleton - mimics a real PDF page */}
                      <div className="p-6 flex flex-col gap-3">
                        <div className="flex flex-col gap-2 items-center mt-4">
                          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                          <div className="h-4 bg-slate-200 dark:bg-slate-700 rounded w-1/2"></div>
                        </div>
                        <div className="h-2.5 bg-slate-200/60 dark:bg-slate-700/60 rounded w-2/5 mx-auto mt-1"></div>
                        <div className="flex flex-col gap-[6px] mt-4">
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-11/12"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-4/5"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                        </div>
                        <div className="flex flex-col gap-[6px] mt-2">
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-5/6"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded w-2/3"></div>
                        </div>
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
                    <div className="absolute inset-0 bg-white dark:bg-slate-900 overflow-hidden">
                      {/* Shimmer overlay */}
                      <div
                        className="absolute inset-0 z-10 pointer-events-none"
                        style={{
                          background: "linear-gradient(90deg, transparent 0%, rgba(148,163,184,0.1) 50%, transparent 100%)",
                          backgroundSize: "200% 100%",
                          animation: "shimmer 1.8s ease-in-out infinite",
                        }}
                      />
                      {/* Paper skeleton - mimics a real PDF page */}
                      <div className="p-8 flex flex-col gap-4">
                        <div className="flex flex-col gap-2.5 items-center mt-4">
                          <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                          <div className="h-5 bg-slate-200 dark:bg-slate-700 rounded w-1/2"></div>
                        </div>
                        <div className="h-3 bg-slate-200/60 dark:bg-slate-700/60 rounded w-2/5 mx-auto mt-1"></div>
                        <div className="flex flex-col gap-2 mt-5">
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-11/12"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-4/5"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-3/4"></div>
                        </div>
                        <div className="flex flex-col gap-2 mt-3">
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-5/6"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-full"></div>
                          <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-2/3"></div>
                        </div>
                        <div className="h-40 bg-slate-100 dark:bg-slate-800 rounded-lg mt-3"></div>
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
          <div className={`overflow-y-auto ${loadPdf ? "w-1/2 p-5 xl:p-8" : "mx-auto max-w-3xl flex-1 p-8 xl:p-10"}`}>
            {paperHeading}
            {/* Abstract */}
            <div className="flex-1" style={{ marginBottom: sp(16) }}>
              <h3 className="font-semibold text-muted-foreground flex items-center gap-1 text-base" style={{ marginBottom: sp(8) }}>
                {abstractLabel || "Abstract"}
              </h3>
              <div
                className={`text-foreground markdown-content max-w-[72ch] break-words ${loadPdf ? "text-base xl:text-lg" : "text-lg xl:text-xl"}`}
                style={{
                  lineHeight: 1.7,
                  hyphens: "auto",
                }}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[rehypeKatex]}
                >
                  {paper.abstract}
                </ReactMarkdown>
              </div>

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

export default React.memo(SwipeCard, (prev, next) =>
  prev.paper.id === next.paper.id &&
  prev.loadPdf === next.loadPdf &&
  prev.fontScale === next.fontScale &&
  prev.reelMode === next.reelMode &&
  prev.abstractLabel === next.abstractLabel
);
