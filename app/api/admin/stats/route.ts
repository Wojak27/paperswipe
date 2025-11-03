import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// GET /api/admin/stats - Get dashboard statistics
export async function GET(request: NextRequest) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const supabase = await createServiceClient();

    // Get total users count
    const { count: totalUsers } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true });

    // Get pro users count
    const { count: proUsers } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('subscription_tier', 'pro');

    // Get total interactions
    const { count: totalInteractions } = await supabase
      .from('interactions')
      .select('*', { count: 'exact', head: true });

    // Get interactions by type
    const { data: interactions } = await supabase
      .from('interactions')
      .select('action');

    const hotCount = interactions?.filter(i => i.action === 'hot').length || 0;
    const skipCount = interactions?.filter(i => i.action === 'skip').length || 0;
    const bookmarkCount = interactions?.filter(i => i.action === 'bookmark').length || 0;

    // Get total promo codes
    const { count: totalPromoCodes } = await supabase
      .from('promo_codes')
      .select('*', { count: 'exact', head: true });

    // Get active promo codes
    const { data: promoCodes } = await supabase
      .from('promo_codes')
      .select('*');

    const activePromoCodes = promoCodes?.filter(code =>
      (!code.expires_at || new Date(code.expires_at) > new Date()) &&
      (!code.max_uses || code.current_uses < code.max_uses)
    ).length || 0;

    // Get total redemptions
    const { count: totalRedemptions } = await supabase
      .from('user_promo_codes')
      .select('*', { count: 'exact', head: true });

    // Get recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { count: newUsersLast7Days } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo.toISOString());

    const { count: interactionsLast7Days } = await supabase
      .from('interactions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo.toISOString());

    return NextResponse.json({
      users: {
        total: totalUsers || 0,
        pro: proUsers || 0,
        free: (totalUsers || 0) - (proUsers || 0),
        newLast7Days: newUsersLast7Days || 0,
      },
      interactions: {
        total: totalInteractions || 0,
        hot: hotCount,
        skip: skipCount,
        bookmark: bookmarkCount,
        last7Days: interactionsLast7Days || 0,
      },
      promoCodes: {
        total: totalPromoCodes || 0,
        active: activePromoCodes,
        totalRedemptions: totalRedemptions || 0,
      },
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return NextResponse.json(
      { error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
