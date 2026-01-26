'use client';

import { useState, useEffect, useCallback } from 'react';

export interface ApprovedSource {
  id: string;
  pdf_url: string;
  source_name: string | null;
  approved_at: string;
}

interface UseApprovedSourcesResult {
  sources: ApprovedSource[];
  isLoading: boolean;
  primarySource: ApprovedSource | null;
  approveSource: (pdfUrl: string, sourceName?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

/**
 * Hook for fetching and managing approved PDF sources for a work
 */
export function useApprovedSources(workId: string): UseApprovedSourcesResult {
  const [sources, setSources] = useState<ApprovedSource[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Extract short ID
  const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

  // Fetch approved sources
  const fetchSources = useCallback(async () => {
    if (!shortId) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const response = await fetch(`/api/works/${shortId}/approved-sources`);
      const data = await response.json();
      setSources(data.sources || []);
    } catch (error) {
      console.error('Error fetching approved sources:', error);
      setSources([]);
    } finally {
      setIsLoading(false);
    }
  }, [shortId]);

  // Fetch on mount
  useEffect(() => {
    fetchSources();
  }, [fetchSources]);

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

      // Refresh the list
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
    approveSource,
    refresh: fetchSources,
  };
}
