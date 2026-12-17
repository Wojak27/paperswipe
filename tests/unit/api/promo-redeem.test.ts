import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseFake } from '../../helpers/supabase-fake';

let userClient = createSupabaseFake();
let adminClient = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => userClient.client,
  getAdminClient: () => adminClient.client,
}));

import { POST } from '@/app/api/promo/redeem/route';

const USER = { id: 'user-1' };
const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/promo/redeem', { method: 'POST', body: JSON.stringify(body) }));
const claimReturns = (row: unknown) => {
  adminClient = createSupabaseFake({}, { rpc: () => ({ data: [row] }) });
};

beforeEach(() => {
  userClient = createSupabaseFake({}, { user: USER });
  adminClient = createSupabaseFake();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /api/promo/redeem', () => {
  it('requires sign-in', async () => {
    userClient = createSupabaseFake({}, { user: null });
    expect((await post({ code: 'X' })).status).toBe(401);
    expect(adminClient.rpcCalls).toHaveLength(0);
  });

  it('requires a code', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ code: 123 })).status).toBe(400);
    expect(adminClient.rpcCalls).toHaveLength(0);
  });

  it('redeems atomically in the database for the signed-in user, normalising the code', async () => {
    claimReturns({ status: 'ok', promo_type: 'free_forever', discount_percent: null });

    const res = await post({ code: '  launch50 ' });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, benefit: 'pro_tier' });
    expect(adminClient.rpcCalls).toEqual([
      { name: 'claim_promo_code', args: { p_code: 'LAUNCH50', p_user_id: 'user-1' } },
    ]);
    // Regression: the route used to update profiles and promo_codes with the
    // user's own client, which relied on users being able to set their own tier.
    expect(userClient.ops).toHaveLength(0);
  });

  it('returns the discount for discount codes', async () => {
    claimReturns({ status: 'ok', promo_type: 'discount', discount_percent: 20 });
    expect(await (await post({ code: 'TWENTY' })).json()).toEqual({
      success: true,
      message: 'Discount code applied! 20% off your next purchase.',
      benefit: 'discount',
      discount_percent: 20,
    });
  });

  it.each([
    ['invalid', 404, 'Invalid promo code'],
    ['expired', 400, 'This promo code has expired'],
    ['exhausted', 400, 'This promo code has been fully redeemed'],
    ['already_redeemed', 400, 'You have already redeemed this code'],
  ])('maps "%s" to HTTP %d', async (status, http, message) => {
    claimReturns({ status, promo_type: null, discount_percent: null });
    const res = await post({ code: 'X' });
    expect(res.status).toBe(http);
    expect(await res.json()).toEqual({ error: message });
  });

  it('returns a generic 500 when the database call fails', async () => {
    adminClient = createSupabaseFake({}, { rpc: () => ({ error: { message: 'function does not exist' } }) });
    const res = await post({ code: 'X' });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to redeem promo code' });
  });
});
