import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/lib/store';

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
  const [layout, setLayout] = useState<LayoutPreference>('list-left');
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
            const savedLayout = data.preferences?.layout as LayoutPreference;
            if (savedLayout === 'list-left' || savedLayout === 'list-right') {
              setLayout(savedLayout);
            }
          }
        } catch (error) {
          console.error('Error loading layout preference:', error);
        }
      } else {
        // Load from localStorage for anonymous users
        const saved = localStorage.getItem('layoutPreference');
        if (saved === 'list-left' || saved === 'list-right') {
          setLayout(saved);
        }
      }
      setIsLoading(false);
    };

    loadPreference();
  }, [isAuthenticated]);

  // Swap layout function
  const swapLayout = useCallback(async () => {
    const newLayout: LayoutPreference = layout === 'list-left' ? 'list-right' : 'list-left';
    setLayout(newLayout);

    if (isAuthenticated) {
      // Save to database
      try {
        await fetch('/api/user/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            preferences: { layout: newLayout },
          }),
        });
      } catch (error) {
        console.error('Error saving layout preference:', error);
      }
    } else {
      // Save to localStorage for anonymous users
      localStorage.setItem('layoutPreference', newLayout);
    }
  }, [layout, isAuthenticated]);

  return {
    layout,
    swapLayout,
    isLoading,
  };
}
