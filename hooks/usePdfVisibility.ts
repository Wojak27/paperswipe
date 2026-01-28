import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store';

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
  const [showPdf, setShowPdf] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  // Load preference on mount
  useEffect(() => {
    const loadPreference = async () => {
      if (isAuthenticated) {
        // Load from database
        try {
          const response = await fetch('/api/user/preferences');
          if (response.ok) {
            const data = await response.json();
            const savedShowPdf = data.preferences?.showPdf;
            if (typeof savedShowPdf === 'boolean') {
              setShowPdf(savedShowPdf);
            }
          }
        } catch (error) {
          console.error('Error loading PDF visibility preference:', error);
        }
      } else {
        // Load from localStorage for anonymous users
        const saved = localStorage.getItem('pdfVisibility');
        if (saved !== null) {
          setShowPdf(saved === 'true');
        }
      }
      setIsLoading(false);
    };

    loadPreference();
  }, [isAuthenticated]);

  // Toggle PDF visibility
  const togglePdf = useCallback(async () => {
    const newShowPdf = !showPdf;
    setShowPdf(newShowPdf);

    if (isAuthenticated) {
      // Save to database
      try {
        await fetch('/api/user/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            preferences: { showPdf: newShowPdf },
          }),
        });
      } catch (error) {
        console.error('Error saving PDF visibility preference:', error);
      }
    } else {
      // Save to localStorage for anonymous users
      localStorage.setItem('pdfVisibility', String(newShowPdf));
    }
  }, [showPdf, isAuthenticated]);

  return {
    showPdf,
    togglePdf,
    isLoading,
  };
}
