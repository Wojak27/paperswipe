import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '@/lib/store';

interface UserPreferences {
  layout?: 'list-left' | 'list-right';
  showPdf?: boolean;
  [key: string]: unknown;
}

// Module-level cache: a single in-flight promise shared across all hook instances
let prefetchPromise: Promise<UserPreferences | null> | null = null;
let cachedPreferences: UserPreferences | null = null;
let cacheUserId: string | null = null;

function fetchPreferences(): Promise<UserPreferences | null> {
  if (!prefetchPromise) {
    prefetchPromise = fetch('/api/user/preferences')
      .then(res => {
        if (!res.ok) return null;
        return res.json().then(data => {
          cachedPreferences = data.preferences || {};
          return cachedPreferences;
        });
      })
      .catch(() => null)
      .finally(() => {
        prefetchPromise = null; // allow re-fetch after completion
      });
  }
  return prefetchPromise;
}

export function invalidatePreferencesCache() {
  cachedPreferences = null;
  cacheUserId = null;
  prefetchPromise = null;
}

export function useUserPreferences() {
  const { isAuthenticated, user } = useAuthStore();
  const [preferences, setPreferences] = useState<UserPreferences | null>(cachedPreferences);
  const [isLoading, setIsLoading] = useState(!cachedPreferences);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    // Invalidate cache if user changed
    if (user?.id !== cacheUserId) {
      invalidatePreferencesCache();
      hasFetchedRef.current = false;
    }

    if (!isAuthenticated) {
      setPreferences(null);
      setIsLoading(false);
      return;
    }

    // Use cached result if available for the same user
    if (cachedPreferences && user?.id === cacheUserId) {
      setPreferences(cachedPreferences);
      setIsLoading(false);
      return;
    }

    if (hasFetchedRef.current) return;
    hasFetchedRef.current = true;
    cacheUserId = user?.id || null;

    setIsLoading(true);
    fetchPreferences().then(prefs => {
      setPreferences(prefs);
      setIsLoading(false);
    });
  }, [isAuthenticated, user?.id]);

  const updatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    const updated = { ...preferences, ...patch };
    setPreferences(updated);
    cachedPreferences = updated;

    if (isAuthenticated) {
      try {
        await fetch('/api/user/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preferences: patch }),
        });
      } catch (error) {
        console.error('Error saving preferences:', error);
      }
    }
  }, [preferences, isAuthenticated]);

  return { preferences, isLoading, updatePreferences };
}
