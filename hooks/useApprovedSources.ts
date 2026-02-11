'use client';

import { useState, useEffect, useCallback } from 'react';
import { getWorkCache, setWorkCache, clearWorkCache } from '@/lib/workCache';

export interface ApprovedSource {
  id: string;
  pdf_url: string;
  source_name: string | null;
  approved_at: string;
}

export interface SourceTestStats {
  success: number;
  fail: number;
}

interface UseApprovedSourcesResult {
  sources: ApprovedSource[];
  isLoading: boolean;
  primarySource: ApprovedSource | null;
  testStats: Record<string, SourceTestStats>;
  approveSource: (pdfUrl: string, sourceName?: string) => Promise<boolean>;
  logTestResult: (pdfUrl: string, success: boolean, sourceName?: string, errorMessage?: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const SOURCES_CACHE_KEY = 'approved-sources';

/**
 * Hook for fetching and managing approved PDF sources for a work
 */
export function useApprovedSources(workId: string): UseApprovedSourcesResult {
  const [sources, setSources] = useState<ApprovedSource[]>([]);
  const [testStats, setTestStats] = useState<Record<string, SourceTestStats>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Extract short ID
  const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

  // Reset loading state immediately when workId changes
  useEffect(() => {
    setIsLoading(true);
    setSources([]);
    setTestStats({});
  }, [shortId]);

  // Fetch approved sources (with in-memory cache)
  const fetchSources = useCallback(async () => {
    if (!shortId) {
      setIsLoading(false);
      return;
    }

    // Check persistent cache first
    const cached = getWorkCache<{ sources: ApprovedSource[]; stats: Record<string, SourceTestStats> }>(shortId, SOURCES_CACHE_KEY);
    if (cached) {
      setSources(cached.sources);
      setTestStats(cached.stats);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const [sourcesRes, statsRes] = await Promise.all([
        fetch(`/api/works/${shortId}/approved-sources`),
        fetch(`/api/works/${shortId}/source-tests`),
      ]);

      if (!sourcesRes.ok || !statsRes.ok) {
        console.warn(`[useApprovedSources] Non-OK response: sources=${sourcesRes.status}, stats=${statsRes.status}`);
        return;
      }

      const sourcesData = await sourcesRes.json();
      const statsData = await statsRes.json();

      const resolvedSources = sourcesData.sources || [];
      const resolvedStats = statsData.stats || {};

      setSources(resolvedSources);
      setTestStats(resolvedStats);

      // Cache the result persistently
      setWorkCache(shortId, SOURCES_CACHE_KEY, { sources: resolvedSources, stats: resolvedStats });
    } catch (error) {
      console.error('Error fetching approved sources:', error);
      setSources([]);
      setTestStats({});
    } finally {
      setIsLoading(false);
    }
  }, [shortId]);

  // Fetch on mount
  useEffect(() => {
    fetchSources();
  }, [fetchSources]);

  // Log a test result
  const logTestResult = useCallback(async (
    pdfUrl: string,
    success: boolean,
    sourceName?: string,
    errorMessage?: string
  ): Promise<void> => {
    if (!shortId) return;

    try {
      await fetch(`/api/works/${shortId}/source-tests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pdf_url: pdfUrl,
          source_name: sourceName,
          success,
          error_message: errorMessage,
        }),
      });

      // Update local stats optimistically
      setTestStats(prev => {
        const existing = prev[pdfUrl] || { success: 0, fail: 0 };
        return {
          ...prev,
          [pdfUrl]: {
            success: existing.success + (success ? 1 : 0),
            fail: existing.fail + (success ? 0 : 1),
          },
        };
      });
    } catch (error) {
      console.error('Error logging test result:', error);
    }
  }, [shortId]);

  // Approve a source
  const approveSource = useCallback(async (pdfUrl: string, sourceName?: string): Promise<boolean> => {
    try {
      const response = await fetch(`/api/works/${shortId}/approved-sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdf_url: pdfUrl, source_name: sourceName }),
      });

      if (!response.ok) {
        return false;
      }

      // Invalidate cache and refresh
      clearWorkCache(shortId, SOURCES_CACHE_KEY);
      await fetchSources();
      return true;
    } catch (error) {
      console.error('Error approving source:', error);
      return false;
    }
  }, [shortId, fetchSources]);

  // Get the primary (most recently approved) source
  const primarySource = sources.length > 0 ? sources[0] : null;

  return {
    sources,
    isLoading,
    primarySource,
    testStats,
    approveSource,
    logTestResult,
    refresh: fetchSources,
  };
}
