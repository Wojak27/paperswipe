'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';

export type FeedMode = 'new' | 'relevant' | 'smart';

/**
 * Hook to manage feed mode preference
 * Stores preference in database per user
 */
export function useFeedMode() {
  const [mode, setModeState] = useState<FeedMode>('new');
  const [loading, setLoading] = useState(true);
  const [isPro, setIsPro] = useState(false);

  const supabase = createClient();

  // Load initial mode from database
  useEffect(() => {
    async function loadMode() {
      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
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
          setIsPro(profile.subscription_tier === 'pro' || profile.subscription_tier === 'lifetime');

          // Set mode from database, fallback to 'new'
          const savedMode = profile.feed_mode as FeedMode || 'new';

          // If user is free tier and tries to use smart mode, fall back to 'new'
          if (savedMode === 'smart' && profile.subscription_tier !== 'pro' && profile.subscription_tier !== 'lifetime') {
            setModeState('new');
            // Update database to reflect actual mode
            await supabase
              .from('profiles')
              .update({ feed_mode: 'new' })
              .eq('user_id', user.id);
          } else {
            setModeState(savedMode);
          }
        }
      } catch (error) {
        console.error('Error loading feed mode:', error);
      } finally {
        setLoading(false);
      }
    }

    loadMode();
  }, []);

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
