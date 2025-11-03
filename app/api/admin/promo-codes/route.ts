import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET /api/admin/promo-codes - List all promo codes
export async function GET(request: NextRequest) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const supabase = await createServiceClient();

    const { data: promoCodes, error } = await supabase
      .from('promo_codes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Get redemption counts for each code
    const { data: redemptions } = await supabase
      .from('user_promo_codes')
      .select('code');

    const codesWithStats = promoCodes?.map(code => ({
      ...code,
      redemption_count: redemptions?.filter(r => r.code === code.code).length || 0,
      is_active:
        (!code.expires_at || new Date(code.expires_at) > new Date()) &&
        (!code.max_uses || code.current_uses < code.max_uses),
    }));

    return NextResponse.json({ promoCodes: codesWithStats });
  } catch (error) {
    console.error('Error fetching promo codes:', error);
    return NextResponse.json(
      { error: 'Failed to fetch promo codes' },
      { status: 500 }
    );
  }
}

// POST /api/admin/promo-codes - Create new promo code
export async function POST(request: NextRequest) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { code, type, discount_percent, max_uses, expires_at } = body;

    if (!code || !type) {
      return NextResponse.json(
        { error: 'Code and type are required' },
        { status: 400 }
      );
    }

    if (!['discount', 'free_forever'].includes(type)) {
      return NextResponse.json(
        { error: 'Invalid type. Must be discount or free_forever' },
        { status: 400 }
      );
    }

    if (type === 'discount' && !discount_percent) {
      return NextResponse.json(
        { error: 'Discount percent is required for discount type' },
        { status: 400 }
      );
    }

    const supabase = await createServiceClient();

    const { data: promoCode, error } = await supabase
      .from('promo_codes')
      .insert({
        code: code.toUpperCase(),
        type,
        discount_percent: type === 'discount' ? discount_percent : null,
        max_uses,
        current_uses: 0,
        expires_at: expires_at || null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'Promo code already exists' },
          { status: 409 }
        );
      }
      throw error;
    }

    // Log the action
    await logAdminAction(
      adminUserId,
      'create_promo_code',
      'promo_codes',
      promoCode.code,
      { type, discount_percent, max_uses, expires_at }
    );

    return NextResponse.json({ promoCode }, { status: 201 });
  } catch (error) {
    console.error('Error creating promo code:', error);
    return NextResponse.json(
      { error: 'Failed to create promo code' },
      { status: 500 }
    );
  }
}
