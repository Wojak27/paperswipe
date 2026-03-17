'use client';

import { useEffect } from 'react';

/**
 * Sets the _ps_verified cookie client-side.
 * Crawlers don't execute JS, so they never get this cookie
 * and are blocked from entity pages by middleware.
 * Setting it client-side (instead of via Set-Cookie header)
 * allows Vercel's CDN to cache server responses.
 */
export default function VerifyCookie() {
  useEffect(() => {
    if (!document.cookie.includes('_ps_verified')) {
      document.cookie = '_ps_verified=1; path=/; max-age=86400; SameSite=Lax';
    }
  }, []);
  return null;
}
