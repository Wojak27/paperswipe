'use client';

import React, { createContext, useContext, useRef, ReactNode } from 'react';

interface PDFCacheContextType {
  getCache: (paperId: string) => ImageData | null;
  setCache: (paperId: string, imageData: ImageData) => void;
  hasCache: (paperId: string) => boolean;
}

const PDFCacheContext = createContext<PDFCacheContextType | undefined>(undefined);

export function PDFCacheProvider({ children }: { children: ReactNode }) {
  const cacheRef = useRef<Map<string, ImageData>>(new Map());

  const getCache = (paperId: string): ImageData | null => {
    return cacheRef.current.get(paperId) || null;
  };

  const setCache = (paperId: string, imageData: ImageData): void => {
    cacheRef.current.set(paperId, imageData);
  };

  const hasCache = (paperId: string): boolean => {
    return cacheRef.current.has(paperId);
  };

  return (
    <PDFCacheContext.Provider value={{ getCache, setCache, hasCache }}>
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
