import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Anonymous, cookie-less Supabase client for reading public data on the server.
 *
 * The cookie-based client in ./server.ts calls `cookies()`, which opts a page
 * out of static generation and ISR: every view is then rendered on demand and
 * can never be cached. Pages that only read publicly readable tables (e.g.
 * `works`) should use this client so they can be prerendered and revalidated.
 *
 * It carries no user session, so RLS treats it as the `anon` role.
 */
let publicClient: SupabaseClient | null = null;

export function getPublicClient(): SupabaseClient {
  if (!publicClient) {
    publicClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return publicClient;
}
