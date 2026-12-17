import { describe, it, expect, vi } from 'vitest';

const createClient = vi.fn((url: string, key: string, options: unknown) => ({ url, key, options }));
vi.mock('@supabase/supabase-js', () => ({ createClient: (...a: [string, string, unknown]) => createClient(...a) }));
// If this client ever touched request cookies, pages using it could no longer
// be prerendered or cached.
vi.mock('next/headers', () => ({
  cookies: () => {
    throw new Error('the public client must not read cookies');
  },
}));

describe('getPublicClient', () => {
  it('is one anonymous client with no session handling', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
    const { getPublicClient } = await import('@/lib/supabase/public');

    const a = getPublicClient();
    expect(getPublicClient()).toBe(a);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith('http://supabase.test', 'anon-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  });
});
