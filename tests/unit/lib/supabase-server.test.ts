import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const createSupabaseClient = vi.fn((url: string, key: string, options?: any) => ({ kind: 'supabase-js', url, key, options }));
const createServerClient = vi.fn((url: string, key: string, options?: any) => ({ kind: 'ssr', url, key, options }));
const cookieStore = {
  get: vi.fn((name: string) => (name === 'sb-test-auth-token' ? { value: 'session-cookie' } : undefined)),
  set: vi.fn(),
};

vi.mock('@supabase/supabase-js', () => ({ createClient: (...a: [string, string, any]) => createSupabaseClient(...a) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: (...a: [string, string, any]) => createServerClient(...a) }));
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

beforeEach(() => {
  vi.resetModules();
  createSupabaseClient.mockClear();
  createServerClient.mockClear();
  cookieStore.get.mockClear();
  cookieStore.set.mockReset();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
});

const load = () => import('@/lib/supabase/server');

describe('getAdminClient', () => {
  it('creates one service-role client without session persistence and reuses it', async () => {
    const { getAdminClient } = await load();
    const a = getAdminClient();
    const b = getAdminClient();
    expect(a).toBe(b);
    expect(createSupabaseClient).toHaveBeenCalledTimes(1);
    expect(createSupabaseClient).toHaveBeenCalledWith('http://supabase.test', 'service-key', {
      auth: { persistSession: false },
    });
  });
});

describe('createServiceClient', () => {
  it('is a real service-role client that never sees the request cookies', async () => {
    // Regression: it built a cookie-aware client with the service key, so a
    // signed-in caller's session JWT replaced the service role on every query.
    const { createServiceClient, getAdminClient } = await load();
    const client = await createServiceClient();
    expect(client).toBe(getAdminClient());
    expect(createServerClient).not.toHaveBeenCalled();
    expect(cookieStore.get).not.toHaveBeenCalled();
  });
});

describe('createClient', () => {
  it('builds an anon client backed by the request cookies', async () => {
    const { createClient } = await load();
    const client: any = await createClient();
    expect(client).toMatchObject({ kind: 'ssr', url: 'http://supabase.test', key: 'anon-key' });

    const { cookies } = client.options;
    expect(cookies.get('sb-test-auth-token')).toBe('session-cookie');
    expect(cookies.get('missing')).toBeUndefined();
    cookies.set('a', '1', { path: '/' });
    expect(cookieStore.set).toHaveBeenCalledWith({ name: 'a', value: '1', path: '/' });
    cookies.remove('a', { path: '/' });
    expect(cookieStore.set).toHaveBeenLastCalledWith({ name: 'a', value: '', path: '/' });
  });

  it('ignores cookie writes from server components, where they are not allowed', async () => {
    cookieStore.set.mockImplementation(() => {
      throw new Error('Cookies can only be modified in a Server Action or Route Handler');
    });
    const { createClient } = await load();
    const client: any = await createClient();
    expect(() => client.options.cookies.set('a', '1', {})).not.toThrow();
    expect(() => client.options.cookies.remove('a', {})).not.toThrow();
  });
});

describe('createClientFromRequest', () => {
  it('uses the bearer token when the extension sends one', async () => {
    const { createClientFromRequest } = await load();
    const req = new NextRequest('http://localhost/api/x', { headers: { Authorization: 'Bearer user-jwt' } });
    const client: any = await createClientFromRequest(req);
    expect(client).toMatchObject({ kind: 'supabase-js', key: 'anon-key' });
    expect(client.options.global.headers.Authorization).toBe('Bearer user-jwt');
  });

  it('falls back to cookies otherwise', async () => {
    const { createClientFromRequest } = await load();
    const client: any = await createClientFromRequest(new NextRequest('http://localhost/api/x'));
    expect(client.kind).toBe('ssr');
  });
});
