'use client';

import { useEffect, useRef } from 'react';
import { DBPaper } from '@/lib/papers';
import { usePDFCache } from '@/lib/pdfCache';

interface UsePdfPreloaderOptions {
  papers: DBPaper[];
  currentIndex: number;
  preloadCount?: number; // How many papers ahead to preload (default: 10)
  enabled?: boolean; // Whether preloading is enabled (default: true)
}

/**
 * Hook to preload PDFs in the background for smoother swiping experience.
 * Preloads the next N papers when approaching the end of the loaded stack.
 */
export function usePdfPreloader({
  papers,
  currentIndex,
  preloadCount = 10,
  enabled = true,
}: UsePdfPreloaderOptions) {
  const pdfCache = usePDFCache();
  const preloadedSet = useRef<Set<string>>(new Set());
  const activeRequests = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    if (!enabled || !pdfCache.isReady) return;

    const preloadPdfs = async () => {
      // Calculate which papers to preload
      const papersToPreload: DBPaper[] = [];
      for (let i = 0; i < preloadCount; i++) {
        const index = currentIndex + i;
        if (index < papers.length) {
          papersToPreload.push(papers[index]);
        }
      }

      // Preload each paper that hasn't been preloaded yet
      for (const paper of papersToPreload) {
        const paperId = paper.id.replace('http://arxiv.org/abs/', '');

        // Skip if already preloaded or currently loading
        if (preloadedSet.current.has(paperId) || activeRequests.current.has(paperId)) {
          continue;
        }

        // Check if already in cache
        const isCached = await pdfCache.hasCache(paperId);
        if (isCached) {
          console.log(`[PDF Preloader] Already cached: ${paperId}`);
          preloadedSet.current.add(paperId);
          continue;
        }

        // Start preloading in the background
        console.log(`[PDF Preloader] Starting preload for: ${paperId}`);

        const controller = new AbortController();
        activeRequests.current.set(paperId, controller);

        // Preload asynchronously without blocking
        (async () => {
          try {
            await pdfCache.getOrFetch(paperId, async () => {
              // Fetch PDF via proxy to avoid CORS issues
              const proxyParams = new URLSearchParams({
                paperId: paperId,
                pdfUrl: paper.best_oa_location?.pdf_url || '',
              });

              // Add DOI if available for Unpaywall fallback
              if (paper.doi) {
                proxyParams.append('doi', paper.doi);
              }

              const proxyUrl = `/api/pdf-proxy?${proxyParams.toString()}`;
              const response = await fetch(proxyUrl, {
                signal: controller.signal,
              });

              if (!response.ok) {
                throw new Error(`Failed to fetch PDF: ${response.status}`);
              }

              const blob = await response.blob();
              console.log(`[PDF Preloader] Successfully preloaded: ${paperId} (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);
              return blob;
            });

            preloadedSet.current.add(paperId);
          } catch (error: any) {
            if (error.name === 'AbortError') {
              console.log(`[PDF Preloader] Preload aborted for: ${paperId}`);
            } else {
              console.error(`[PDF Preloader] Error preloading ${paperId}:`, error);
            }
          } finally {
            activeRequests.current.delete(paperId);
          }
        })();
      }

      // Clean up preloaded set - remove papers that are far behind
      const minRelevantIndex = Math.max(0, currentIndex - 5);
      for (const paperId of preloadedSet.current) {
        const paperIndex = papers.findIndex(p => p.id.includes(paperId));
        if (paperIndex !== -1 && paperIndex < minRelevantIndex) {
          preloadedSet.current.delete(paperId);
        }
      }
    };

    preloadPdfs();
  }, [currentIndex, papers, preloadCount, pdfCache, enabled]);

  // Cleanup: abort ongoing preloads when component unmounts or papers change
  useEffect(() => {
    return () => {
      // Abort all active requests
      for (const controller of activeRequests.current.values()) {
        controller.abort();
      }
      activeRequests.current.clear();
    };
  }, [papers]);

  return {
    preloadedCount: preloadedSet.current.size,
    isPreloading: activeRequests.current.size > 0,
  };
}
