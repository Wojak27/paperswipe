import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseFake, eqFilter } from '../../helpers/supabase-fake';

let userClient = createSupabaseFake();
let adminClient = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => userClient.client,
  getAdminClient: () => adminClient.client,
}));

const retrieve = vi.fn();
vi.mock('stripe', () => ({
  default: class {
    checkout = { sessions: { retrieve: (...a: unknown[]) => retrieve(...a) } };
  },
}));

vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_dummy');
const { POST } = await import('@/app/api/stripe/verify-session/route');

const USER = { id: 'user-1' };
const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/stripe/verify-session', { method: 'POST', body: JSON.stringify(body) }));
const paidSession = (over = {}) => ({
  metadata: { supabase_user_id: 'user-1' },
  payment_status: 'paid',
  subscription: 'sub_123',
  ...over,
});

beforeEach(() => {
  retrieve.mockReset();
  userClient = createSupabaseFake({}, { user: USER });
  adminClient = createSupabaseFake();
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});

describe('POST /api/stripe/verify-session', () => {
  it('requires a session id and a signed-in user', async () => {
    expect((await post({})).status).toBe(400);
    userClient = createSupabaseFake({}, { user: null });
    expect((await post({ sessionId: 'cs_1' })).status).toBe(401);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("refuses another user's checkout session", async () => {
    retrieve.mockResolvedValue(paidSession({ metadata: { supabase_user_id: 'someone-else' } }));
    expect((await post({ sessionId: 'cs_1' })).status).toBe(403);
    expect(adminClient.ops).toHaveLength(0);
  });

  it('refuses an unpaid session', async () => {
    retrieve.mockResolvedValue(paidSession({ payment_status: 'unpaid' }));
    expect((await post({ sessionId: 'cs_1' })).status).toBe(400);
    expect(adminClient.ops).toHaveLength(0);
  });

  it('upgrades the verified user through the service-role client', async () => {
    retrieve.mockResolvedValue(paidSession());

    const res = await post({ sessionId: 'cs_1' });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, subscription_tier: 'pro', subscription_status: 'active' });
    const [update] = adminClient.opsFor('profiles', 'update');
    expect(update.values).toEqual({
      subscription_tier: 'pro',
      stripe_subscription_id: 'sub_123',
      subscription_status: 'active',
    });
    expect(eqFilter(update, 'user_id')).toBe('user-1');
    // The user's own client must not be the one writing subscription fields.
    expect(userClient.opsFor('profiles')).toHaveLength(0);
  });

  it('reports a failed profile update', async () => {
    retrieve.mockResolvedValue(paidSession());
    adminClient = createSupabaseFake({ profiles: () => ({ error: { message: 'boom' } }) });
    expect((await post({ sessionId: 'cs_1' })).status).toBe(500);
  });

  it('reports a Stripe failure without details', async () => {
    retrieve.mockRejectedValue(new Error('No such checkout.session: cs_x; key sk_live_...'));
    const res = await post({ sessionId: 'cs_x' });
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('sk_live');
  });
});
