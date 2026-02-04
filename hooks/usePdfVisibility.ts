import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store';
import { useUserPreferences } from './useUserPreferences';

interface UsePdfVisibilityReturn {
  showPdf: boolean;
  togglePdf: () => void;
  isLoading: boolean;
}

/**
 * Hook to manage user's PDF visibility preference
 * Syncs with database for authenticated users, falls back to localStorage
 */
export function usePdfVisibility(): UsePdfVisibilityReturn {
  const { isAuthenticated } = useAuthStore();
  const { preferences, isLoading: prefsLoading, updatePreferences } = useUserPreferences();
  const [showPdf, setShowPdf] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isAuthenticated) {
      if (!prefsLoading) {
        const savedShowPdf = preferences?.showPdf;
        if (typeof savedShowPdf === 'boolean') {
          setShowPdf(savedShowPdf);
        }
        setIsLoading(false);
      }
    } else {
      const saved = localStorage.getItem('pdfVisibility');
      if (saved !== null) {
        setShowPdf(saved === 'true');
      }
      setIsLoading(false);
    }
  }, [isAuthenticated, prefsLoading, preferences]);

  const togglePdf = useCallback(() => {
    const newShowPdf = !showPdf;
    setShowPdf(newShowPdf);

    if (isAuthenticated) {
      updatePreferences({ showPdf: newShowPdf });
    } else {
      localStorage.setItem('pdfVisibility', String(newShowPdf));
    }
  }, [showPdf, isAuthenticated, updatePreferences]);

  return { showPdf, togglePdf, isLoading };
}
