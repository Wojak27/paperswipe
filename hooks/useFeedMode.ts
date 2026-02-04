'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type FeedMode = 'new' | 'relevant' | 'citations' | 'smart' | 'related' | 'references';

/**
 * Hook to manage feed mode preference
 * Prioritizes URL parameter over database preference
 */
export function useFeedMode() {
  const searchParams = useSearchParams();
  const [mode, setModeState] = useState<FeedMode>('relevant');
  const [loading, setLoading] = useState(true);
  const [isPro, setIsPro] = useState(false);

  const supabase = createClient();

  // Load initial mode from URL parameter or database
  useEffect(() => {
    async function loadMode() {
      try {
        // First, check URL parameter
        const urlMode = searchParams.get('mode') as FeedMode;
        console.log('[useFeedMode] Loading mode, URL mode:', urlMode);

        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          // Not authenticated, use URL mode or default
          if (urlMode && ['new', 'relevant', 'citations', 'related', 'references'].includes(urlMode)) {
            setModeState(urlMode);
          }
          setLoading(false);
          return;
        }

        // Get profile with feed mode preference
        const { data: profile } = await supabase
          .from('profiles')
          .select('feed_mode, subscription_tier')
          .eq('user_id', user.id)
          .single();

        if (profile) {
          setIsPro(profile.subscription_tier === 'pro' || profile.subscription_tier === 'lifetime' || profile.subscription_tier === 'ultra');

          // URL parameter takes precedence over database
          if (urlMode && (urlMode === 'new' || urlMode === 'relevant' || urlMode === 'citations' || urlMode === 'smart' || urlMode === 'related' || urlMode === 'references')) {
            // If user is free tier and URL has smart mode, fall back to 'relevant'
            if (urlMode === 'smart' && profile.subscription_tier !== 'pro' && profile.subscription_tier !== 'lifetime' && profile.subscription_tier !== 'ultra') {
              console.log('[useFeedMode] Setting mode to relevant (smart mode not allowed for free tier)');
              setModeState('relevant');
            } else {
              console.log('[useFeedMode] Setting mode from URL:', urlMode);
              setModeState(urlMode);
            }
          } else {
            // No URL parameter, use database preference
            const savedMode = profile.feed_mode as FeedMode || 'relevant';

            // If user is free tier and tries to use smart mode, fall back to 'relevant'
            if (savedMode === 'smart' && profile.subscription_tier !== 'pro' && profile.subscription_tier !== 'lifetime') {
              setModeState('relevant');
            } else {
              setModeState(savedMode);
            }
          }
        } else if (urlMode && (urlMode === 'new' || urlMode === 'relevant' || urlMode === 'citations' || urlMode === 'related' || urlMode === 'references')) {
          // No profile but has valid URL mode
          setModeState(urlMode);
        }
      } catch (error) {
        console.error('Error loading feed mode:', error);
      } finally {
        setLoading(false);
      }
    }

    loadMode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Function to change mode
  const setMode = async (newMode: FeedMode) => {
    // Prevent free users from using smart mode
    if (newMode === 'smart' && !isPro) {
      console.error('Smart mode requires Pro subscription');
      return false;
    }

    // Update local state immediately
    setModeState(newMode);

    // Persist to database
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        const { error } = await supabase
          .from('profiles')
          .update({ feed_mode: newMode })
          .eq('user_id', user.id);

        if (error) {
          console.error('Error updating feed mode:', error);
          return false;
        }
      }

      return true;
    } catch (error) {
      console.error('Error persisting feed mode:', error);
      return false;
    }
  };

  return {
    mode,
    setMode,
    loading,
    isPro,
  };
}
