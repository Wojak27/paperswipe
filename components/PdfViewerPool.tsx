"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import PaperPdfViewer, { NoPdfInfo } from "./PaperPdfViewer";
import { PDFCacheProvider } from "@/lib/pdfCache";
import { DBPaper } from "@/lib/papers";

interface PoolEntry {
  paper: DBPaper;
  lastActiveAt: number;
  isLoaded: boolean;
  isNoPdf: boolean;
  noPdfInfo: NoPdfInfo | null;
}

export type ActivePaperStatus = "loading" | "already-loaded" | "no-pdf";

interface PdfViewerPoolProps {
  activePaper: DBPaper | null;
  projectId?: string;
  enableAnnotations?: boolean;
  showPdf?: boolean;
  onPdfLoaded?: () => void;
  onNoPdf?: (info: NoPdfInfo) => void;
  onPageChange?: (currentPage: number, totalPages: number) => void;
  initialPageMap?: Record<string, number | undefined>;
  /** Called when active paper changes with its cached status */
  onActivePaperStatus?: (status: ActivePaperStatus) => void;
  /** Max number of cached instances (default 3) */
  maxCached?: number;
  /** Eviction timeout in ms for idle instances (default 5 minutes) */
  evictionMs?: number;
  /** All papers in the project (for project-aware chat context) */
  projectPapers?: DBPaper[];
  /** Project name (for project-aware chat context) */
  projectName?: string;
  /** Called when a note is saved via the chatbot */
  onNoteSaved?: () => void;
}

const DEFAULT_MAX_CACHED = 3;
const DEFAULT_EVICTION_MS = 5 * 60 * 1000;
const EVICTION_CHECK_INTERVAL = 30_000;

export default function PdfViewerPool({
  activePaper,
  projectId,
  enableAnnotations,
  showPdf = true,
  onPdfLoaded,
  onNoPdf,
  onPageChange,
  initialPageMap,
  onActivePaperStatus,
  maxCached = DEFAULT_MAX_CACHED,
  evictionMs = DEFAULT_EVICTION_MS,
  projectPapers,
  projectName,
  onNoteSaved,
}: PdfViewerPoolProps) {
  const [pool, setPool] = useState<Map<string, PoolEntry>>(new Map());
  const activePaperIdRef = useRef<string | null>(null);
  const onPdfLoadedRef = useRef(onPdfLoaded);
  const onNoPdfRef = useRef(onNoPdf);
  const onActivePaperStatusRef = useRef(onActivePaperStatus);

  // Keep callback refs fresh
  useEffect(() => { onPdfLoadedRef.current = onPdfLoaded; }, [onPdfLoaded]);
  useEffect(() => { onNoPdfRef.current = onNoPdf; }, [onNoPdf]);
  useEffect(() => { onActivePaperStatusRef.current = onActivePaperStatus; }, [onActivePaperStatus]);

  // Update pool when active paper changes
  useEffect(() => {
    if (!activePaper) {
      activePaperIdRef.current = null;
      return;
    }

    const paperId = activePaper.id;
    activePaperIdRef.current = paperId;

    // Track what status to report — will be called after setPool completes
    let pendingStatus: ActivePaperStatus | null = null;
    let pendingNoPdfInfo: NoPdfInfo | null = null;
    let shouldFirePdfLoaded = false;

    setPool((prev) => {
      const existing = prev.get(paperId);

      if (existing) {
        // Paper already in pool — update lastActiveAt
        const next = new Map(prev);
        next.set(paperId, { ...existing, lastActiveAt: Date.now() });

        // Determine cached status (callbacks deferred to after setPool)
        if (existing.isLoaded) {
          pendingStatus = "already-loaded";
          shouldFirePdfLoaded = true;
        } else if (existing.isNoPdf) {
          pendingStatus = "no-pdf";
          pendingNoPdfInfo = existing.noPdfInfo;
        } else {
          pendingStatus = "loading";
        }

        return next;
      }

      // New paper — add to pool
      pendingStatus = "loading";
      const next = new Map(prev);
      next.set(paperId, {
        paper: activePaper,
        lastActiveAt: Date.now(),
        isLoaded: false,
        isNoPdf: false,
        noPdfInfo: null,
      });

      // Evict oldest if over max
      while (next.size > maxCached) {
        let oldestKey: string | null = null;
        let oldestTime = Infinity;
        for (const [key, entry] of next) {
          if (key !== paperId && entry.lastActiveAt < oldestTime) {
            oldestTime = entry.lastActiveAt;
            oldestKey = key;
          }
        }
        if (oldestKey) {
          next.delete(oldestKey);
        } else {
          break;
        }
      }

      return next;
    });

    // Notify parent after setPool — avoids setState-during-render warning
    if (pendingStatus) {
      onActivePaperStatusRef.current?.(pendingStatus);
    }
    if (shouldFirePdfLoaded) {
      Promise.resolve().then(() => onPdfLoadedRef.current?.());
    }
    if (pendingNoPdfInfo) {
      Promise.resolve().then(() => onNoPdfRef.current?.(pendingNoPdfInfo!));
    }
  }, [activePaper?.id, maxCached]);

  // Periodic eviction of stale instances
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setPool((prev) => {
        let changed = false;
        const next = new Map(prev);
        for (const [key, entry] of next) {
          if (key !== activePaperIdRef.current && now - entry.lastActiveAt > evictionMs) {
            next.delete(key);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, EVICTION_CHECK_INTERVAL);
    return () => clearInterval(timer);
  }, [evictionMs]);

  // Callback factory for per-instance onPdfLoaded
  const handleInstancePdfLoaded = useCallback((paperId: string) => {
    setPool((prev) => {
      const entry = prev.get(paperId);
      if (!entry || entry.isLoaded) return prev;
      const next = new Map(prev);
      next.set(paperId, { ...entry, isLoaded: true });
      return next;
    });
    // Forward to parent only if this is the active paper
    if (activePaperIdRef.current === paperId) {
      onPdfLoadedRef.current?.();
    }
  }, []);

  // Callback factory for per-instance onNoPdf
  const handleInstanceNoPdf = useCallback((paperId: string, info: NoPdfInfo) => {
    setPool((prev) => {
      const entry = prev.get(paperId);
      if (!entry) return prev;
      const next = new Map(prev);
      next.set(paperId, { ...entry, isNoPdf: true, noPdfInfo: info });
      return next;
    });
    if (activePaperIdRef.current === paperId) {
      onNoPdfRef.current?.(info);
    }
  }, []);

  if (!activePaper) return null;

  return (
    <PDFCacheProvider>
      {Array.from(pool.entries()).map(([paperId, entry]) => {
        const isActive = paperId === activePaper.id;
        return (
          <div
            key={paperId}
            className="h-full w-full"
            style={{
              display: isActive ? "block" : "none",
            }}
          >
            <PaperPdfViewer
              paper={entry.paper}
              projectId={projectId}
              enableAnnotations={enableAnnotations}
              showPdf={isActive ? showPdf : true}
              onPdfLoaded={() => handleInstancePdfLoaded(paperId)}
              onNoPdf={(info) => handleInstanceNoPdf(paperId, info)}
              onPageChange={isActive ? onPageChange : undefined}
              initialPage={initialPageMap?.[paperId]}
              projectPapers={projectPapers}
              projectName={projectName}
              onNoteSaved={onNoteSaved}
            />
          </div>
        );
      })}
    </PDFCacheProvider>
  );
}
