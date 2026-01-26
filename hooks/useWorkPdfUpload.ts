'use client';

import { useState, useCallback, useEffect } from 'react';
import { processPDF } from '@/lib/pdf-utils';

export type UploadStatus =
  | 'idle'
  | 'validating'
  | 'compressing'
  | 'hashing'
  | 'uploading'
  | 'success'
  | 'error';

export interface UploadState {
  status: UploadStatus;
  progress: number;
  error?: string;
  pdfUrl?: string;
  compressionRatio?: number;
  isDuplicate?: boolean;
}

export interface UploadCredits {
  used: number;
  limit: number;
  remaining: number;
  isPro: boolean;
}

interface UseWorkPdfUploadResult {
  state: UploadState;
  credits: UploadCredits | null;
  canUpload: boolean;
  canUploadReason?: string;
  existingPdfUrl?: string;
  upload: (file: File) => Promise<void>;
  reset: () => void;
  checkCanUpload: () => Promise<void>;
}

const initialState: UploadState = {
  status: 'idle',
  progress: 0,
};

const initialCredits: UploadCredits = {
  used: 0,
  limit: 10,
  remaining: 10,
  isPro: false,
};

/**
 * Hook for uploading PDFs for a specific work
 * Handles compression, hashing, deduplication, and upload credits
 */
export function useWorkPdfUpload(workId: string): UseWorkPdfUploadResult {
  const [state, setState] = useState<UploadState>(initialState);
  const [credits, setCredits] = useState<UploadCredits | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [canUploadReason, setCanUploadReason] = useState<string | undefined>();
  const [existingPdfUrl, setExistingPdfUrl] = useState<string | undefined>();

  // Extract short ID
  const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

  // Check if upload is allowed for this work
  const checkCanUpload = useCallback(async () => {
    try {
      const response = await fetch(`/api/works/${shortId}/can-upload`);
      const data = await response.json();

      setCanUpload(data.canUpload);
      setCanUploadReason(data.reason);
      // Set existing PDF URL if one was already uploaded for this work
      if (data.existingPdfUrl) {
        setExistingPdfUrl(data.existingPdfUrl);
      }
    } catch (error) {
      console.error('Error checking upload eligibility:', error);
      setCanUpload(false);
      setCanUploadReason('Failed to check eligibility');
    }
  }, [shortId]);

  // Fetch upload credits
  const fetchCredits = useCallback(async () => {
    try {
      const response = await fetch('/api/user/upload-credits');
      if (response.ok) {
        const data = await response.json();
        setCredits(data);
      }
    } catch (error) {
      console.error('Error fetching upload credits:', error);
    }
  }, []);

  // Initialize on mount
  useEffect(() => {
    checkCanUpload();
    fetchCredits();
  }, [checkCanUpload, fetchCredits]);

  // Reset state
  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  // Upload function
  const upload = useCallback(async (file: File) => {
    try {
      // Start processing
      setState({ status: 'validating', progress: 10 });

      // Process PDF (validate, compress, hash)
      setState({ status: 'compressing', progress: 30 });

      const processed = await processPDF(file);

      setState({
        status: 'hashing',
        progress: 60,
        compressionRatio: processed.compressionRatio,
      });

      // Upload to server
      setState(prev => ({ ...prev, status: 'uploading', progress: 80 }));

      const formData = new FormData();
      formData.append('file', processed.blob, file.name);
      formData.append('hash', processed.hash);
      formData.append('originalSize', processed.originalSize.toString());

      const response = await fetch(`/api/works/${shortId}/upload`, {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Upload failed');
      }

      // Success!
      setState({
        status: 'success',
        progress: 100,
        pdfUrl: result.pdfUrl,
        compressionRatio: processed.compressionRatio,
        isDuplicate: result.isDuplicate,
      });

      // Refresh credits
      fetchCredits();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      setState({
        status: 'error',
        progress: 0,
        error: message,
      });
    }
  }, [shortId, fetchCredits]);

  return {
    state,
    credits,
    canUpload,
    canUploadReason,
    existingPdfUrl,
    upload,
    reset,
    checkCanUpload,
  };
}
