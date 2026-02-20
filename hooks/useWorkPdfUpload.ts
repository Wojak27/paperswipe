'use client';

import { useState, useCallback, useEffect } from 'react';
import { processPDF } from '@/lib/pdf-utils';
import { createClient } from '@/lib/supabase/client';
import { getWorkCache, setWorkCache, clearWorkCache } from '@/lib/workCache';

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
  hasOwnUpload: boolean;
  isCheckingUpload: boolean;
  upload: (file: File) => Promise<string | undefined>;
  removeUpload: () => Promise<boolean>;
  reset: () => void;
  checkCanUpload: () => Promise<void>;
  prepareUpload: () => Promise<void>;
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

const UPLOAD_CACHE_KEY = 'uploaded-pdf';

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
  const [hasOwnUpload, setHasOwnUpload] = useState(false);
  const [isCheckingUpload, setIsCheckingUpload] = useState(true);

  // Extract short ID
  const shortId = workId.replace(/^https:\/\/openalex\.org\//, '');

  // Check if upload is allowed for this work
  const checkCanUpload = useCallback(async () => {
    try {
      const response = await fetch(`/api/works/${shortId}/can-upload`);
      if (!response.ok) {
        console.warn(`[useWorkPdfUpload] can-upload returned ${response.status}`);
        return;
      }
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

  // Check if user has their own upload (with persistent sessionStorage cache)
  const checkOwnUpload = useCallback(async () => {
    // Check persistent cache first
    const cached = getWorkCache<{ pdfUrl?: string; hasUpload: boolean }>(shortId, UPLOAD_CACHE_KEY);
    if (cached) {
      setHasOwnUpload(cached.hasUpload);
      if (cached.pdfUrl) setExistingPdfUrl(cached.pdfUrl);
      setIsCheckingUpload(false);
      return;
    }

    setIsCheckingUpload(true);
    try {
      const response = await fetch(`/api/works/${shortId}/uploaded-pdf`);
      if (!response.ok) {
        console.warn(`[useWorkPdfUpload] uploaded-pdf returned ${response.status}`);
        return;
      }
      const data = await response.json();
      setHasOwnUpload(data.hasUpload || false);
      if (data.pdfUrl) {
        setExistingPdfUrl(data.pdfUrl);
      }
      // Cache the result persistently
      setWorkCache(shortId, UPLOAD_CACHE_KEY, {
        hasUpload: data.hasUpload || false,
        pdfUrl: data.pdfUrl,
      });
    } catch (error) {
      console.error('Error checking own upload:', error);
      setHasOwnUpload(false);
    } finally {
      setIsCheckingUpload(false);
    }
  }, [shortId]);

  // Remove user's own upload
  const removeUpload = useCallback(async (): Promise<boolean> => {
    try {
      const response = await fetch(`/api/works/${shortId}/uploaded-pdf`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        return false;
      }

      // Reset states and invalidate cache
      setHasOwnUpload(false);
      setExistingPdfUrl(undefined);
      setState(initialState);
      clearWorkCache(shortId, UPLOAD_CACHE_KEY);

      // Refresh upload eligibility
      await checkCanUpload();

      return true;
    } catch (error) {
      console.error('Error removing upload:', error);
      return false;
    }
  }, [shortId, checkCanUpload]);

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

  // Only check for existing upload on mount (needed for PDF loading priority).
  // can-upload and upload-credits are lazy — fetched when prepareUpload() is called.
  useEffect(() => {
    if (!shortId) return;
    checkOwnUpload();
  }, [checkOwnUpload, shortId]);

  // Lazy initializer: fetch can-upload + credits on demand (called before showing upload UI)
  const prepareUpload = useCallback(async () => {
    if (!shortId) return;
    await Promise.all([checkCanUpload(), fetchCredits()]);
  }, [shortId, checkCanUpload, fetchCredits]);

  // Reset state
  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  // Upload function — uploads directly to Supabase Storage (bypasses Vercel body limit),
  // then registers the file in the database via a lightweight API call.
  const upload = useCallback(async (file: File): Promise<string | undefined> => {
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

      // Upload directly to Supabase Storage from the browser
      setState(prev => ({ ...prev, status: 'uploading', progress: 70 }));

      const storagePath = `${processed.hash}.pdf`;
      const supabase = createClient();

      const { error: storageError } = await supabase.storage
        .from('user-pdfs')
        .upload(storagePath, processed.blob, {
          contentType: 'application/pdf',
          upsert: false,
        });

      if (storageError) {
        const isDuplicate = storageError.message?.includes('already exists')
          || storageError.message?.includes('Duplicate');
        if (isDuplicate) {
          console.log(`[useWorkPdfUpload] File already exists in storage (${processed.hash}), reusing`);
        } else {
          throw new Error(`Storage upload failed: ${storageError.message}`);
        }
      }

      // Register the upload in the database (lightweight JSON call, no file body)
      setState(prev => ({ ...prev, progress: 90 }));

      const response = await fetch(`/api/works/${shortId}/register-upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hash: processed.hash,
          fileSize: processed.compressedSize,
          originalSize: processed.originalSize,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Upload failed');
        throw new Error(errorText);
      }

      const result = await response.json();

      // Success! Invalidate cache so next check fetches fresh data
      clearWorkCache(shortId, UPLOAD_CACHE_KEY);
      setHasOwnUpload(true);
      setExistingPdfUrl(result.pdfUrl);
      setState({
        status: 'success',
        progress: 100,
        pdfUrl: result.pdfUrl,
        compressionRatio: processed.compressionRatio,
        isDuplicate: result.isDuplicate,
      });

      // Refresh credits
      fetchCredits();

      return result.pdfUrl;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      setState({
        status: 'error',
        progress: 0,
        error: message,
      });
      return undefined;
    }
  }, [shortId, fetchCredits]);

  return {
    state,
    credits,
    canUpload,
    canUploadReason,
    existingPdfUrl,
    hasOwnUpload,
    isCheckingUpload,
    upload,
    removeUpload,
    reset,
    checkCanUpload,
    prepareUpload,
  };
}
