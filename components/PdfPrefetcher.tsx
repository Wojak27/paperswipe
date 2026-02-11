"use client";

import { useEffect, useRef } from "react";
import { DBPaper } from "@/lib/papers";
import { usePDFCache } from "@/lib/pdfCache";

const PREFETCH_AHEAD = 3; // How many papers ahead to prefetch
const PREFETCH_DELAY = 1500; // ms after index change before starting prefetch
const MAX_CONCURRENT = 1; // One prefetch at a time to avoid saturating bandwidth

interface PdfPrefetcherProps {
  papers: DBPaper[];
  currentIndex: number;
  enabled: boolean;
}

function getPdfUrl(paper: DBPaper): string | null {
  return (
    paper.best_oa_location?.pdf_url ||
    paper.open_access?.oa_url ||
    paper.primary_location?.pdf_url ||
    paper.locations?.find((l) => l.pdf_url)?.pdf_url ||
    null
  );
}

function buildProxyUrl(paper: DBPaper, pdfUrl: string): string {
  const params = new URLSearchParams({ paperId: paper.id, pdfUrl });
  if (paper.doi) params.append("doi", paper.doi);
  return `/api/pdf-proxy?${params.toString()}`;
}

export default function PdfPrefetcher({ papers, currentIndex, enabled }: PdfPrefetcherProps) {
  const pdfCache = usePDFCache();
  const pdfCacheRef = useRef(pdfCache);
  pdfCacheRef.current = pdfCache;
  const prefetchingRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!enabled || !pdfCache.isReady) return;

    // Debounce: wait a bit after index change so we don't prefetch during rapid swiping
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      const cache = pdfCacheRef.current;

      // Collect papers to prefetch (currentIndex+2 through currentIndex+2+PREFETCH_AHEAD)
      // Skip currentIndex and currentIndex+1 since VerticalReel already renders those
      const targets: { paper: DBPaper; cacheKey: string; proxyUrl: string }[] = [];

      for (let i = 2; i < 2 + PREFETCH_AHEAD; i++) {
        const idx = currentIndex + i;
        const paper = papers[idx];
        if (!paper) continue;

        const pdfUrl = getPdfUrl(paper);
        if (!pdfUrl) continue;

        const cacheKey = `${paper.id}-source-0`;
        if (prefetchingRef.current.has(cacheKey)) continue;

        const cached = await cache.hasCache(cacheKey);
        if (cached) continue;

        targets.push({ paper, cacheKey, proxyUrl: buildProxyUrl(paper, pdfUrl) });
      }

      // Fetch sequentially to avoid bandwidth saturation
      for (const { cacheKey, proxyUrl } of targets) {
        if (prefetchingRef.current.has(cacheKey)) continue;
        prefetchingRef.current.add(cacheKey);

        try {
          console.log(`[Prefetch] Fetching: ${cacheKey}`);
          const response = await fetch(proxyUrl);
          if (!response.ok) continue;

          const contentType = response.headers.get("content-type");
          if (contentType && !contentType.includes("application/pdf")) continue;

          const blob = await response.blob();
          await pdfCacheRef.current.setCache(cacheKey, blob);
          console.log(`[Prefetch] Cached: ${cacheKey} (${(blob.size / 1024).toFixed(0)}KB)`);
        } catch {
          // Silent fail — prefetch is best-effort
        }
      }
    }, PREFETCH_DELAY);

    return () => clearTimeout(timerRef.current);
  }, [currentIndex, enabled, papers, pdfCache.isReady]);

  return null; // Renders nothing
}
