"use client";

import { useState, useRef } from "react";
import { Button } from '@/components/ui/button';
import { NoPdfInfo } from "./PaperPdfViewer";
import {
  PanelLeftOpen,
  MousePointer2,
  Square,
  ChevronLeft,
  ChevronRight,
  ZoomOut,
  ZoomIn,
  Maximize2,
  FileText,
  ExternalLink,
  Upload,
  ChevronDown,
  ChevronUp,
  Loader2,
  BookOpen,
  RefreshCw,
} from "lucide-react";

const shimmerStyle = `
  @keyframes shimmer {
    0% { background-position: -200% 0; }
    100% { background-position: 200% 0; }
  }
  @keyframes fadeOut {
    from { opacity: 1; }
    to { opacity: 0; }
  }
`;

function extractDomain(url?: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

interface PdfLoadingSkeletonProps {
  isHiding: boolean;
  noPdfInfo?: NoPdfInfo | null;
  onUploadPdf?: (file: File) => Promise<void>;
  onViewMetadata?: () => void;
  onRetry?: () => void;
}

export default function PdfLoadingSkeleton({
  isHiding,
  noPdfInfo,
  onUploadPdf,
  onViewMetadata,
  onRetry,
}: PdfLoadingSkeletonProps) {
  const [showAllSources, setShowAllSources] = useState(false);
  const [uploadState, setUploadState] = useState<
    "idle" | "uploading" | "success" | "error"
  >("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sources =
    noPdfInfo?.locations?.filter(
      (loc) => loc.pdf_url || loc.landing_page_url,
    ) || [];

  const displayedSources = showAllSources ? sources : sources.slice(0, 4);
  const hasMoreSources = sources.length > 4;

  const getSourceName = (loc: (typeof sources)[0]) =>
    loc.source?.display_name ||
    extractDomain(loc.landing_page_url || loc.pdf_url) ||
    "Unknown Source";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadPdf) {
      setUploadState("uploading");
      setUploadError(null);
      try {
        await onUploadPdf(file);
        setUploadState("success");
      } catch (err) {
        setUploadState("error");
        setUploadError(err instanceof Error ? err.message : "Upload failed");
      }
    }
    if (e.target) e.target.value = "";
  };

  return (
    <>
      <style>{shimmerStyle}</style>
      <div
        className="absolute inset-0 z-10 bg-background flex flex-col"
        style={{
          animation: isHiding ? "fadeOut 0.3s ease-out forwards" : "none",
        }}
      >
        {/* Toolbar - only show when loading (not for "No PDF" state) */}
        {!noPdfInfo && (
          <div className="border-b border-border bg-muted/30 p-2 flex items-center gap-2 flex-wrap">
            <div className="h-10 w-10 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
              <PanelLeftOpen className="h-5 w-5" />
            </div>
            <div className="w-px h-6 bg-border" />
            <div className="flex items-center gap-1">
              <div className="h-8 gap-1.5 px-3 flex items-center rounded-md bg-primary/10 text-muted-foreground/50">
                <MousePointer2 className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Select</span>
              </div>
              <div className="h-8 gap-1.5 px-3 flex items-center rounded-md text-muted-foreground/50">
                <Square className="h-4 w-4" />
                <span className="hidden sm:inline text-xs">Area</span>
              </div>
            </div>
            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ChevronLeft className="h-4 w-4" />
              </div>
              <span className="text-xs text-muted-foreground/50 min-w-[60px] text-center">
                1 / 1
              </span>
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ChevronRight className="h-4 w-4" />
              </div>
            </div>
            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ZoomOut className="h-4 w-4" />
              </div>
              <div className="h-8 px-2 flex items-center justify-center rounded-md text-xs text-muted-foreground/50 min-w-[50px]">
                Fit
              </div>
              <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
                <ZoomIn className="h-4 w-4" />
              </div>
            </div>
            <div className="w-px h-6 bg-border" />
            <div className="h-8 w-8 p-0 flex items-center justify-center rounded-md text-muted-foreground/50">
              <Maximize2 className="h-4 w-4" />
            </div>
          </div>
        )}

        {/* Content area - either shimmer or "No PDF" message */}
        <div className="flex-1 flex items-center justify-center overflow-hidden p-4">
          {noPdfInfo ? (
            <div className="bg-card border border-border shadow-lg rounded-sm flex flex-col items-center justify-center gap-6 w-full h-full max-w-3xl p-8">
              <FileText className="h-16 w-16 text-muted-foreground/50" />
              <div className="text-center">
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  No PDF Available
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  We couldn&apos;t find an open access PDF for this paper. You
                  can try one of the sources below or upload your own PDF.
                </p>
              </div>

              {/* CTA: View Abstract / Metadata */}
              {onViewMetadata && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onViewMetadata}
                  className="gap-2"
                >
                  <BookOpen className="h-4 w-4" />
                  Read the Abstract
                </Button>
              )}

              {/* Source buttons */}
              {sources.length > 0 && (
                <div className="flex flex-col gap-2 w-full max-w-sm">
                  <p className="text-xs text-muted-foreground text-center mb-1">
                    Available sources:
                  </p>
                  {displayedSources.map((loc, i) => {
                    const name = getSourceName(loc);
                    return (
                      <div key={i} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-muted-foreground truncate">
                            {name}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {loc.landing_page_url && (
                            <a
                              href={loc.landing_page_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 hover:bg-muted rounded-md text-xs transition-colors"
                            >
                              <span className="truncate">Page</span>
                              <ExternalLink className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                            </a>
                          )}
                          {loc.pdf_url && (
                            <a
                              href={loc.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 hover:bg-muted rounded-md text-xs transition-colors"
                            >
                              <span className="truncate">PDF</span>
                              <ExternalLink className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {hasMoreSources && (
                    <button
                      onClick={() => setShowAllSources(!showAllSources)}
                      className="flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
                    >
                      {showAllSources ? (
                        <>
                          Show less <ChevronUp className="h-3 w-3" />
                        </>
                      ) : (
                        <>
                          Show all ({sources.length}){" "}
                          <ChevronDown className="h-3 w-3" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Upload PDF button */}
              {onUploadPdf && (
                <div className="flex flex-col items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {uploadState === "uploading" ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      <p className="text-sm text-muted-foreground">
                        Uploading PDF...
                      </p>
                    </div>
                  ) : uploadState === "error" ? (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-sm text-red-600">
                        {uploadError || "Upload failed"}
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setUploadState("idle");
                          fileInputRef.current?.click();
                        }}
                        className="gap-2"
                      >
                        <Upload className="h-4 w-4" />
                        Try Again
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2"
                    >
                      <Upload className="h-4 w-4" />
                      Upload PDF
                    </Button>
                  )}
                </div>
              )}

              {/* Retry button */}
              {onRetry && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onRetry}
                  className="gap-2 text-muted-foreground"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try fetching again
                </Button>
              )}
            </div>
          ) : (
            // Loading - show shimmer
            <div className="bg-card border border-border shadow-lg rounded-sm flex flex-col p-8 gap-4 w-full h-full max-w-3xl">
              {/* Paper header skeleton */}
              <div
                className="h-6 w-3/4 rounded"
                style={{
                  background:
                    "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 2.5s infinite",
                }}
              />
              <div
                className="h-4 w-1/2 rounded"
                style={{
                  background:
                    "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 2.5s infinite",
                }}
              />
              {/* Abstract skeleton */}
              <div className="mt-4 space-y-2">
                {[...Array(6)].map((_, i) => (
                  <div
                    key={i}
                    className="h-3 rounded"
                    style={{
                      width: i === 5 ? "60%" : "100%",
                      background:
                        "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                      backgroundSize: "200% 100%",
                      animation: "shimmer 2.5s infinite",
                      animationDelay: `${i * 0.1}s`,
                    }}
                  />
                ))}
              </div>
              {/* Content skeleton */}
              <div className="mt-6 space-y-2 flex-1">
                {[...Array(12)].map((_, i) => (
                  <div
                    key={i}
                    className="h-2.5 rounded"
                    style={{
                      width: i % 4 === 3 ? "75%" : "100%",
                      background:
                        "linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.15) 50%, hsl(var(--muted)) 75%)",
                      backgroundSize: "200% 100%",
                      animation: "shimmer 2.5s infinite",
                      animationDelay: `${i * 0.05}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
