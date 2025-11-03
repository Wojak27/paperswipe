import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, updateUserTier, logAdminAction } from '@/lib/admin';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// PATCH /api/admin/users/[id] - Update user subscription tier or role
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { subscription_tier, role } = body;
    const targetUserId = params.id;

    if (!subscription_tier && !role) {
      return NextResponse.json(
        { error: 'subscription_tier or role is required' },
        { status: 400 }
      );
    }

    const supabase = await createServiceClient();

    // Build update object
    const updates: any = {};
    if (subscription_tier) {
      if (!['free', 'pro'].includes(subscription_tier)) {
        return NextResponse.json(
          { error: 'Invalid subscription_tier. Must be free or pro' },
          { status: 400 }
        );
      }
      updates.subscription_tier = subscription_tier;
    }

    if (role) {
      if (!['user', 'admin'].includes(role)) {
        return NextResponse.json(
          { error: 'Invalid role. Must be user or admin' },
          { status: 400 }
        );
      }
      updates.role = role;
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('user_id', targetUserId)
      .select()
      .single();

    if (error) throw error;

    if (!profile) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Log the action
    await logAdminAction(
      adminUserId,
      'update_user',
      'profiles',
      targetUserId,
      updates
    );

    return NextResponse.json({ profile });
  } catch (error) {
    console.error('Error updating user:', error);
    return NextResponse.json(
      { error: 'Failed to update user' },
      { status: 500 }
    );
  }
}

// GET /api/admin/users/[id] - Get user details
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const adminUserId = await requireAdmin();

  if (!adminUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const targetUserId = params.id;
    const supabase = await createServiceClient();

    // Get profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', targetUserId)
      .single();

    if (profileError) throw profileError;

    // Get email from auth.users
    const { data: authData } = await supabase.auth.admin.getUserById(targetUserId);

    // Get interaction stats
    const { data: interactions } = await supabase
      .from('interactions')
      .select('action')
      .eq('user_id', targetUserId);

    const stats = {
      hot_count: interactions?.filter(i => i.action === 'hot').length || 0,
      skip_count: interactions?.filter(i => i.action === 'skip').length || 0,
      bookmark_count: interactions?.filter(i => i.action === 'bookmark').length || 0,
    };

    // Get current quota
    const { data: quota } = await supabase
      .from('user_quotas')
      .select('*')
      .eq('user_id', targetUserId)
      .eq('date', new Date().toISOString().split('T')[0])
      .single();

    return NextResponse.json({
      profile: {
        ...profile,
        email: authData.user?.email || 'N/A',
      },
      stats,
      quota: quota || { rights_used: 0, bookmarks_used: 0 },
    });
  } catch (error) {
    console.error('Error fetching user:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user' },
      { status: 500 }
    );
  }
}
