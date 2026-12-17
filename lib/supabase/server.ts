import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient as createSupabaseClient, SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

/**
 * Singleton admin client for service-role operations.
 * Reused across requests within the same serverless invocation.
 * No per-user auth context needed since service role bypasses RLS.
 */
let _adminClient: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  if (!_adminClient) {
    _adminClient = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } }
    );
  }
  return _adminClient;
}

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value, ...options });
          } catch (error) {
            // Server component, ignore
          }
        },
        remove(name: string, options: CookieOptions) {
          try {
            cookieStore.set({ name, value: '', ...options });
          } catch (error) {
            // Server component, ignore
          }
        },
      },
    }
  );
}

/**
 * Create a Supabase client from a request, supporting both cookie and header-based auth.
 * Useful for Chrome extensions that pass tokens via Authorization header.
 */
export async function createClientFromRequest(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');

  // If Authorization header is present, use token-based auth
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const supabase = createSupabaseClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      }
    );
    return supabase;
  }

  // Otherwise, fall back to cookie-based auth
  return createClient();
}

/**
 * Service-role client for privileged server-side operations. Bypasses RLS, so
 * callers must do their own authorization first.
 *
 * This used to build a cookie-aware client with the service key. When the
 * request carried a signed-in user's session cookie, that client sent the
 * user's JWT as the bearer token, so queries silently ran under that user's
 * RLS instead of as the service role. It now always returns the real
 * service-role client; it stays async so existing `await` call sites are
 * unchanged.
 */
export async function createServiceClient(): Promise<SupabaseClient> {
  return getAdminClient();
}
