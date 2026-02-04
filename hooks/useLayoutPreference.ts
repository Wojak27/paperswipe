import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store';
import { useUserPreferences } from './useUserPreferences';

export type LayoutPreference = 'list-left' | 'list-right';

interface UseLayoutPreferenceReturn {
  layout: LayoutPreference;
  swapLayout: () => void;
  isLoading: boolean;
}

/**
 * Hook to manage user's layout preference (list on left or right)
 * Syncs with database for authenticated users, falls back to localStorage
 */
export function useLayoutPreference(): UseLayoutPreferenceReturn {
  const { isAuthenticated } = useAuthStore();
  const { preferences, isLoading: prefsLoading, updatePreferences } = useUserPreferences();
  const [layout, setLayout] = useState<LayoutPreference>('list-left');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (isAuthenticated) {
      if (!prefsLoading) {
        const savedLayout = preferences?.layout as LayoutPreference;
        if (savedLayout === 'list-left' || savedLayout === 'list-right') {
          setLayout(savedLayout);
        }
        setIsLoading(false);
      }
    } else {
      const saved = localStorage.getItem('layoutPreference');
      if (saved === 'list-left' || saved === 'list-right') {
        setLayout(saved);
      }
      setIsLoading(false);
    }
  }, [isAuthenticated, prefsLoading, preferences]);

  const swapLayout = useCallback(() => {
    const newLayout: LayoutPreference = layout === 'list-left' ? 'list-right' : 'list-left';
    setLayout(newLayout);

    if (isAuthenticated) {
      updatePreferences({ layout: newLayout });
    } else {
      localStorage.setItem('layoutPreference', newLayout);
    }
  }, [layout, isAuthenticated, updatePreferences]);

  return { layout, swapLayout, isLoading };
}
