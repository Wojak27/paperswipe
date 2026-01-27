'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  compressPdfWithPdfLib,
  CompressionLevel,
  CompressionResult,
} from '@/lib/pdf-compression';

export interface CompressionState {
  status: 'idle' | 'initializing' | 'compressing' | 'complete' | 'error';
  progress: number;
  result?: CompressionResult;
  error?: string;
  gsWasmAvailable: boolean;
}

interface WorkerMessage {
  type: string;
  id?: string;
  result?: {
    outputData: Uint8Array;
    originalSize: number;
    compressedSize: number;
    compressionRatio: number;
    processingTimeMs: number;
  };
  error?: string;
  available?: boolean;
  progress?: number;
}

/**
 * Hook for PDF compression with Web Worker support
 *
 * Uses Ghostscript WASM when available for maximum compression,
 * falls back to pdf-lib for basic optimization.
 */
export function usePdfCompression() {
  const [state, setState] = useState<CompressionState>({
    status: 'idle',
    progress: 0,
    gsWasmAvailable: false,
  });

  const workerRef = useRef<Worker | null>(null);
  const messageIdRef = useRef(0);
  const pendingRef = useRef<Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>>(
    new Map()
  );

  // Send message to worker and get response
  const sendWorkerMessage = useCallback(
    (type: string, data?: unknown): Promise<{ result?: WorkerMessage['result']; available?: boolean }> => {
      return new Promise((resolve, reject) => {
        if (!workerRef.current) {
          reject(new Error('Worker not available'));
          return;
        }

        const id = String(++messageIdRef.current);
        pendingRef.current.set(id, { resolve: resolve as (v: unknown) => void, reject });

        workerRef.current.postMessage({ type, data, id });

        // Timeout after 5 minutes
        setTimeout(() => {
          if (pendingRef.current.has(id)) {
            pendingRef.current.delete(id);
            reject(new Error('Compression timeout'));
          }
        }, 5 * 60 * 1000);
      });
    },
    []
  );

  // Initialize worker
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      workerRef.current = new Worker('/pdf-compress.worker.js');

      workerRef.current.onmessage = (event: MessageEvent<WorkerMessage>) => {
        const { type, id, result, error, available, progress } = event.data;

        // Handle progress updates
        if (type === 'progress' && progress !== undefined) {
          setState((prev) => ({ ...prev, progress }));
          return;
        }

        // Handle responses to pending requests
        if (id) {
          const pending = pendingRef.current.get(id);
          if (pending) {
            pendingRef.current.delete(id);

            if (type.endsWith('-error')) {
              pending.reject(new Error(error || 'Unknown error'));
            } else {
              pending.resolve({ result, available });
            }
          }
        }
      };

      workerRef.current.onerror = (error) => {
        console.error('Worker error:', error);
        setState((prev) => ({ ...prev, gsWasmAvailable: false }));
      };

      // Check if Ghostscript WASM is available
      sendWorkerMessage('check').then((response: { available?: boolean }) => {
        setState((prev) => ({
          ...prev,
          gsWasmAvailable: response.available ?? false,
        }));
      }).catch(() => {
        setState((prev) => ({ ...prev, gsWasmAvailable: false }));
      });
    } catch (error) {
      console.warn('Failed to create compression worker:', error);
    }

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [sendWorkerMessage]);

  // Compress PDF using best available method
  const compress = useCallback(
    async (file: File, level: CompressionLevel = 'ebook'): Promise<CompressionResult> => {
      setState({
        status: 'compressing',
        progress: 0,
        gsWasmAvailable: state.gsWasmAvailable,
      });

      try {
        // Try Ghostscript WASM first (best compression)
        if (state.gsWasmAvailable && workerRef.current) {
          setState((prev) => ({ ...prev, status: 'initializing', progress: 5 }));

          const arrayBuffer = await file.arrayBuffer();
          const inputData = new Uint8Array(arrayBuffer);

          setState((prev) => ({ ...prev, status: 'compressing', progress: 10 }));

          const response = await sendWorkerMessage('compress', {
            inputData,
            level,
          });

          if (response.result) {
            const { outputData, originalSize, compressedSize, compressionRatio, processingTimeMs } =
              response.result;

            // Only use compressed version if it's smaller
            const blob =
              compressedSize < originalSize
                ? new Blob([new Uint8Array(outputData)], { type: 'application/pdf' })
                : file;

            const result: CompressionResult = {
              blob,
              originalSize,
              compressedSize: compressedSize < originalSize ? compressedSize : originalSize,
              compressionRatio: compressedSize < originalSize ? compressionRatio : 1,
              processingTimeMs,
              method: 'ghostscript-wasm',
            };

            setState({
              status: 'complete',
              progress: 100,
              result,
              gsWasmAvailable: true,
            });

            return result;
          }
        }

        // Fall back to pdf-lib
        setState((prev) => ({ ...prev, progress: 30 }));
        const result = await compressPdfWithPdfLib(file, { level });

        setState({
          status: 'complete',
          progress: 100,
          result,
          gsWasmAvailable: state.gsWasmAvailable,
        });

        return result;
      } catch (error) {
        // Fall back to pdf-lib on any error
        console.warn('Ghostscript compression failed, falling back to pdf-lib:', error);

        try {
          const result = await compressPdfWithPdfLib(file, { level });

          setState({
            status: 'complete',
            progress: 100,
            result,
            gsWasmAvailable: false,
          });

          return result;
        } catch (fallbackError) {
          const errorMessage =
            fallbackError instanceof Error ? fallbackError.message : 'Compression failed';

          setState({
            status: 'error',
            progress: 0,
            error: errorMessage,
            gsWasmAvailable: state.gsWasmAvailable,
          });

          // Return original file on complete failure
          return {
            blob: file,
            originalSize: file.size,
            compressedSize: file.size,
            compressionRatio: 1,
            processingTimeMs: 0,
            method: 'pdf-lib',
          };
        }
      }
    },
    [state.gsWasmAvailable, sendWorkerMessage]
  );

  // Reset state
  const reset = useCallback(() => {
    setState((prev) => ({
      status: 'idle',
      progress: 0,
      gsWasmAvailable: prev.gsWasmAvailable,
    }));
  }, []);

  return {
    ...state,
    compress,
    reset,
  };
}
