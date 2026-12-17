import { NextRequest, NextResponse } from 'next/server';
import { createClient, getAdminClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// POST /api/promo/redeem - Redeem a promo code
export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { code } = body;

    if (!code || typeof code !== 'string') {
      return NextResponse.json(
        { error: 'Promo code is required' },
        { status: 400 }
      );
    }

    const upperCode = code.trim().toUpperCase();

    // The whole redemption (validity, per-user uniqueness, max_uses, the usage
    // counter and the upgrade) happens atomically in the database, under the
    // service role. See supabase/migrations/100_claim_promo_code.sql.
    const { data, error } = await getAdminClient().rpc('claim_promo_code', {
      p_code: upperCode,
      p_user_id: user.id,
    });

    if (error) throw error;

    const result = Array.isArray(data) ? data[0] : data;

    switch (result?.status) {
      case 'ok':
        break;
      case 'invalid':
        return NextResponse.json({ error: 'Invalid promo code' }, { status: 404 });
      case 'expired':
        return NextResponse.json({ error: 'This promo code has expired' }, { status: 400 });
      case 'exhausted':
        return NextResponse.json({ error: 'This promo code has been fully redeemed' }, { status: 400 });
      case 'already_redeemed':
        return NextResponse.json({ error: 'You have already redeemed this code' }, { status: 400 });
      default:
        throw new Error(`Unexpected claim_promo_code result: ${JSON.stringify(result)}`);
    }

    if (result.promo_type === 'free_forever') {
      return NextResponse.json({
        success: true,
        message: 'Congratulations! You now have Pro access!',
        benefit: 'pro_tier',
      });
    } else if (result.promo_type === 'discount') {
      return NextResponse.json({
        success: true,
        message: `Discount code applied! ${result.discount_percent}% off your next purchase.`,
        benefit: 'discount',
        discount_percent: result.discount_percent,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error redeeming promo code:', error);
    return NextResponse.json(
      { error: 'Failed to redeem promo code' },
      { status: 500 }
    );
  }
}
