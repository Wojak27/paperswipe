import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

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

    // Check if code exists and is valid
    const { data: promoCode, error: promoError } = await supabase
      .from('promo_codes')
      .select('*')
      .eq('code', upperCode)
      .single();

    if (promoError || !promoCode) {
      return NextResponse.json(
        { error: 'Invalid promo code' },
        { status: 404 }
      );
    }

    // Check if code is expired
    if (promoCode.expires_at && new Date(promoCode.expires_at) < new Date()) {
      return NextResponse.json(
        { error: 'This promo code has expired' },
        { status: 400 }
      );
    }

    // Check if code has reached max uses
    if (promoCode.max_uses && promoCode.current_uses >= promoCode.max_uses) {
      return NextResponse.json(
        { error: 'This promo code has been fully redeemed' },
        { status: 400 }
      );
    }

    // Check if user has already redeemed this code
    const { data: existingRedemption } = await supabase
      .from('user_promo_codes')
      .select('code')
      .eq('user_id', user.id)
      .eq('code', upperCode)
      .single();

    if (existingRedemption) {
      return NextResponse.json(
        { error: 'You have already redeemed this code' },
        { status: 400 }
      );
    }

    // Record redemption
    const { error: redemptionError } = await supabase
      .from('user_promo_codes')
      .insert({
        user_id: user.id,
        code: upperCode,
      });

    if (redemptionError) throw redemptionError;

    // Update promo code usage count
    const { error: updateError } = await supabase
      .from('promo_codes')
      .update({ current_uses: promoCode.current_uses + 1 })
      .eq('code', upperCode);

    if (updateError) throw updateError;

    // Apply benefit to user profile
    if (promoCode.type === 'free_forever') {
      // Upgrade to lifetime tier (same as paying for Alpha Lifetime)
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          subscription_tier: 'lifetime',
          subscription_status: 'active',
        })
        .eq('user_id', user.id);

      if (profileError) throw profileError;

      return NextResponse.json({
        success: true,
        message: 'Congratulations! You now have Lifetime access forever!',
        benefit: 'lifetime_tier',
      });
    } else if (promoCode.type === 'discount') {
      return NextResponse.json({
        success: true,
        message: `Discount code applied! ${promoCode.discount_percent}% off your next purchase.`,
        benefit: 'discount',
        discount_percent: promoCode.discount_percent,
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
