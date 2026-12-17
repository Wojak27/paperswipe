import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseFake, eqFilter } from '../../helpers/supabase-fake';

let service = createSupabaseFake();
let session = createSupabaseFake();
const createServiceRoleClient = vi.fn((_url: string, _key: string) => service.client);

vi.mock('@supabase/supabase-js', () => ({ createClient: (url: string, key: string) => createServiceRoleClient(url, key) }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }));

import { isAdmin, requireAdmin, logAdminAction, getAllUsers, searchUsersByEmail } from '@/lib/admin';

const profiles = (rows: Record<string, any>[]) => (op: any) => {
  if (op.single) {
    const row = rows.find((r) => r.user_id === eqFilter(op, 'user_id'));
    return row ? { data: row } : { data: null, error: { code: 'PGRST116' } };
  }
  const ids = op.filters.find((f: any[]) => f[0] === 'in')?.[2] as string[] | undefined;
  return { data: ids ? rows.filter((r) => ids.includes(r.user_id)) : rows };
};

beforeEach(() => {
  createServiceRoleClient.mockClear();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  service = createSupabaseFake({ profiles: profiles([{ user_id: 'admin-1', role: 'admin' }, { user_id: 'user-1', role: 'user' }]) });
  session = createSupabaseFake({}, { user: null });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('isAdmin', () => {
  it('is true only for a stored admin role, checked with the service-role key', async () => {
    expect(await isAdmin('admin-1')).toBe(true);
    expect(await isAdmin('user-1')).toBe(false);
    expect(createServiceRoleClient).toHaveBeenCalledWith('http://supabase.test', 'service-key');
  });

  it('is false for unknown users, empty ids and database errors', async () => {
    expect(await isAdmin('ghost')).toBe(false);
    expect(await isAdmin('')).toBe(false);
    expect(createServiceRoleClient).toHaveBeenCalledTimes(1); // '' never hits the database
  });
});

describe('requireAdmin', () => {
  it('returns the id of a signed-in admin', async () => {
    session = createSupabaseFake({}, { user: { id: 'admin-1' } });
    expect(await requireAdmin()).toBe('admin-1');
  });
  it('throws for anonymous callers', async () => {
    await expect(requireAdmin()).rejects.toThrow('User not found');
  });
  it('throws for signed-in non-admins', async () => {
    session = createSupabaseFake({}, { user: { id: 'user-1' } });
    await expect(requireAdmin()).rejects.toThrow('User is not an admin');
  });
});

describe('logAdminAction', () => {
  it('writes an audit row', async () => {
    await logAdminAction('admin-1', 'update_user', 'profiles', 'user-1', { tier: 'pro' });
    expect(service.opsFor('admin_audit_log', 'insert')[0].values).toEqual({
      admin_user_id: 'admin-1',
      action: 'update_user',
      target_table: 'profiles',
      target_id: 'user-1',
      details: { tier: 'pro' },
    });
  });
  it('does not throw when the audit insert fails', async () => {
    service = createSupabaseFake({ admin_audit_log: () => ({ error: { message: 'boom' } }) });
    await expect(logAdminAction('admin-1', 'x')).resolves.toBeUndefined();
  });
});

describe('getAllUsers', () => {
  const page = (n: number, total: number) => ({
    data: { users: Array.from({ length: n }, (_, i) => ({ id: `u${i}`, email: `u${i}@example.com` })), total },
    error: null,
  });

  it('merges auth users with their profiles', async () => {
    service = createSupabaseFake({ profiles: profiles([{ user_id: 'u0', role: 'admin', subscription_tier: 'pro' }]) });
    service.client.auth.admin.listUsers.mockResolvedValue(page(2, 2));
    const result = await getAllUsers(1, 20);
    expect(service.client.auth.admin.listUsers).toHaveBeenCalledWith({ page: 1, perPage: 20 });
    expect(result.users[0]).toMatchObject({ id: 'u0', email: 'u0@example.com', role: 'admin', subscription_tier: 'pro' });
    expect(result.users[1]).toMatchObject({ id: 'u1' });
  });

  it('reports the total number of users, not the size of the current page', async () => {
    // Regression: total was the page length, so totalPages was always 1 and the
    // admin user list could never page past the first 20 users.
    service.client.auth.admin.listUsers.mockResolvedValue(page(20, 95));
    const result = await getAllUsers(1, 20);
    expect(result).toMatchObject({ total: 95, page: 1, pageSize: 20, totalPages: 5 });
  });

  it('propagates auth and profile errors', async () => {
    service.client.auth.admin.listUsers.mockResolvedValue({ data: { users: [] }, error: new Error('auth down') });
    await expect(getAllUsers(1, 20)).rejects.toThrow('auth down');

    service = createSupabaseFake({ profiles: () => ({ data: null, error: new Error('db down') }) });
    service.client.auth.admin.listUsers.mockResolvedValue(page(1, 1));
    await expect(getAllUsers(1, 20)).rejects.toThrow('db down');
  });
});

describe('searchUsersByEmail', () => {
  const users = (from: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: `u${from + i}`, email: `person${from + i}@example.com` }));

  it('searches every page of users, not just the first', async () => {
    // Regression: only the default first page (50 users) was searched.
    service = createSupabaseFake({ profiles: profiles([{ user_id: 'u1500', role: 'user' }]) });
    service.client.auth.admin.listUsers
      .mockResolvedValueOnce({ data: { users: users(0, 1000) }, error: null })
      .mockResolvedValueOnce({ data: { users: users(1000, 600) }, error: null });

    const result = await searchUsersByEmail('person1500@');

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'u1500', role: 'user' });
    expect(service.client.auth.admin.listUsers).toHaveBeenCalledTimes(2);
  });

  it('matches case-insensitively', async () => {
    service.client.auth.admin.listUsers.mockResolvedValue({ data: { users: [{ id: 'a', email: 'Ada@Example.com' }] }, error: null });
    expect(await searchUsersByEmail('ADA@example')).toHaveLength(1);
  });

  it('propagates errors', async () => {
    service.client.auth.admin.listUsers.mockResolvedValue({ data: { users: [] }, error: new Error('auth down') });
    await expect(searchUsersByEmail('x')).rejects.toThrow('auth down');
  });
});
