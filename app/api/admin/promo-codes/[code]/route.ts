import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// PATCH /api/admin/promo-codes/[code] - Update promo code
export async function PATCH(
  request: NextRequest,
  { params }: { params: { code: string } }
) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { max_uses, expires_at, discount_percent } = body;
    const code = params.code.toUpperCase();

    const supabase = await createServiceClient();

    // Build update object
    const updates: any = {};
    if (max_uses !== undefined) updates.max_uses = max_uses;
    if (expires_at !== undefined) updates.expires_at = expires_at;
    if (discount_percent !== undefined) updates.discount_percent = discount_percent;

    const { data: promoCode, error } = await supabase
      .from('promo_codes')
      .update(updates)
      .eq('code', code)
      .select()
      .single();

    if (error) throw error;

    if (!promoCode) {
      return NextResponse.json(
        { error: 'Promo code not found' },
        { status: 404 }
      );
    }

    // Log the action
    await logAdminAction(
      adminUserId,
      'update_promo_code',
      'promo_codes',
      code,
      updates
    );

    return NextResponse.json({ promoCode });
  } catch (error) {
    console.error('Error updating promo code:', error);
    return NextResponse.json(
      { error: 'Failed to update promo code' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/promo-codes/[code] - Delete promo code
export async function DELETE(
  request: NextRequest,
  { params }: { params: { code: string } }
) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const code = params.code.toUpperCase();
    const supabase = await createServiceClient();

    const { error } = await supabase
      .from('promo_codes')
      .delete()
      .eq('code', code);

    if (error) throw error;

    // Log the action
    await logAdminAction(
      adminUserId,
      'delete_promo_code',
      'promo_codes',
      code
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting promo code:', error);
    return NextResponse.json(
      { error: 'Failed to delete promo code' },
      { status: 500 }
    );
  }
}
