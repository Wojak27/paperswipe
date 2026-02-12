'use client';

import React, { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';

// IndexedDB database name and store
const DB_NAME = 'paperswipe-pdf-cache';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';
const MAX_CACHE_SIZE = 500 * 1024 * 1024; // 500MB limit

interface CacheEntry {
  paperId: string;
  blob: Blob;
  size: number;
  timestamp: number;
}

interface PDFCacheContextType {
  getCache: (paperId: string) => Promise<Blob | null>;
  setCache: (paperId: string, blob: Blob) => Promise<void>;
  hasCache: (paperId: string) => Promise<boolean>;
  getOrFetch: (paperId: string, fetchFn: () => Promise<Blob>) => Promise<Blob>;
  isReady: boolean;
}

const PDFCacheContext = createContext<PDFCacheContextType | undefined>(undefined);

export function PDFCacheProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<IDBDatabase | null>(null);
  const [isReady, setIsReady] = useState(false);
  const inflightRequests = useRef<Map<string, Promise<Blob>>>(new Map());

  useEffect(() => {
    // Initialize IndexedDB
    const initDB = async () => {
      if (typeof window === 'undefined') return;

      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = () => {
          console.error('Failed to open IndexedDB:', request.error);
          setIsReady(true); // Mark as ready anyway to not block the app
        };

        request.onsuccess = () => {
          const database = request.result;
          setDb(database);
          setIsReady(true);

          // Request persistent storage so the browser won't evict our cached PDFs
          if (navigator.storage?.persist) {
            navigator.storage.persist().catch(() => {});
          }
        };

        request.onupgradeneeded = (event) => {
          const database = (event.target as IDBOpenDBRequest).result;

          // Create object store if it doesn't exist
          if (!database.objectStoreNames.contains(STORE_NAME)) {
            const objectStore = database.createObjectStore(STORE_NAME, { keyPath: 'paperId' });
            objectStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
        };
      } catch (error) {
        console.error('Error initializing IndexedDB:', error);
        setIsReady(true); // Mark as ready anyway
      }
    };

    initDB();
  }, []);

  const getCacheSize = async (): Promise<number> => {
    if (!db) return 0;

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const entries = request.result as CacheEntry[];
        const totalSize = entries.reduce((sum, entry) => sum + entry.size, 0);
        resolve(totalSize);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  };

  const evictOldestEntry = async (): Promise<void> => {
    if (!db) return;

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const index = store.index('timestamp');
      const request = index.openCursor();

      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          cursor.delete();
          resolve();
        } else {
          resolve();
        }
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  };

  const getCache = async (paperId: string): Promise<Blob | null> => {
    if (!db) return null;

    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(paperId);

      request.onsuccess = () => {
        const entry = request.result as CacheEntry | undefined;
        resolve(entry?.blob || null);
      };

      request.onerror = () => {
        console.error('Error getting cache:', request.error);
        resolve(null);
      };
    });
  };

  const setCache = async (paperId: string, blob: Blob): Promise<void> => {
    if (!db) return;

    const size = blob.size;
    const timestamp = Date.now();

    // Check if we need to evict entries to make space
    let currentSize = await getCacheSize();
    while (currentSize + size > MAX_CACHE_SIZE) {
      await evictOldestEntry();
      currentSize = await getCacheSize();
    }

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const entry: CacheEntry = {
        paperId,
        blob,
        size,
        timestamp,
      };

      const request = store.put(entry);

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        console.error('Error setting cache:', request.error);
        reject(request.error);
      };
    });
  };

  const hasCache = async (paperId: string): Promise<boolean> => {
    if (!db) return false;

    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(paperId);

      request.onsuccess = () => {
        resolve(!!request.result);
      };

      request.onerror = () => {
        console.error('Error checking cache:', request.error);
        resolve(false);
      };
    });
  };

  const getOrFetch = async (paperId: string, fetchFn: () => Promise<Blob>): Promise<Blob> => {
    // Check cache first
    const cached = await getCache(paperId);
    if (cached) {
      return cached;
    }

    // Check if there's already an in-flight request for this paper
    const existingRequest = inflightRequests.current.get(paperId);
    if (existingRequest) {
      return existingRequest;
    }

    // Create new request
    const request = (async () => {
      try {
        const blob = await fetchFn();
        await setCache(paperId, blob);
        return blob;
      } finally {
        // Clean up in-flight request
        inflightRequests.current.delete(paperId);
      }
    })();

    // Store in-flight request
    inflightRequests.current.set(paperId, request);
    return request;
  };

  return (
    <PDFCacheContext.Provider value={{ getCache, setCache, hasCache, getOrFetch, isReady }}>
      {children}
    </PDFCacheContext.Provider>
  );
}

export function usePDFCache() {
  const context = useContext(PDFCacheContext);
  if (!context) {
    throw new Error('usePDFCache must be used within PDFCacheProvider');
  }
  return context;
}
