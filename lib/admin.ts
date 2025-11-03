import { createClient, createServiceClient } from './supabase/server';

/**
 * Check if the current user is an admin
 */
export async function isAdmin(userId?: string): Promise<boolean> {
  const supabase = await createClient();

  // Get user ID from session if not provided
  let checkUserId = userId;
  if (!checkUserId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;
    checkUserId = user.id;
  }

  // Check if user has admin role
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('user_id', checkUserId)
    .single();

  return profile?.role === 'admin';
}

/**
 * Middleware to check admin access
 * Returns the admin user ID if authorized, or null if not
 */
export async function requireAdmin(): Promise<string | null> {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const isUserAdmin = await isAdmin(user.id);
  if (!isUserAdmin) return null;

  return user.id;
}

/**
 * Log an admin action for audit trail
 */
export async function logAdminAction(
  adminUserId: string,
  action: string,
  targetTable?: string,
  targetId?: string,
  details?: Record<string, any>
): Promise<void> {
  const supabase = await createServiceClient();

  await supabase.from('admin_audit_log').insert({
    admin_user_id: adminUserId,
    action,
    target_table: targetTable,
    target_id: targetId,
    details,
  });
}

/**
 * Get all users with pagination
 */
export async function getAllUsers(page = 0, pageSize = 50) {
  const supabase = await createServiceClient();

  const { data: users, error, count } = await supabase
    .from('profiles')
    .select(`
      user_id,
      display_name,
      subscription_tier,
      role,
      created_at
    `, { count: 'exact' })
    .range(page * pageSize, (page + 1) * pageSize - 1)
    .order('created_at', { ascending: false });

  if (error) throw error;

  // Get email addresses from auth.users (requires service role)
  const userIds = users?.map(u => u.user_id) || [];
  const { data: authUsers } = await supabase.auth.admin.listUsers();

  const usersWithEmails = users?.map(user => {
    const authUser = authUsers.users.find(au => au.id === user.user_id);
    return {
      ...user,
      email: authUser?.email || 'N/A',
    };
  });

  return {
    users: usersWithEmails || [],
    total: count || 0,
    page,
    pageSize,
    totalPages: Math.ceil((count || 0) / pageSize),
  };
}

/**
 * Update a user's subscription tier
 */
export async function updateUserTier(
  adminUserId: string,
  targetUserId: string,
  newTier: 'free' | 'pro'
): Promise<boolean> {
  const supabase = await createServiceClient();

  const { error } = await supabase
    .from('profiles')
    .update({ subscription_tier: newTier })
    .eq('user_id', targetUserId);

  if (error) throw error;

  // Log the action
  await logAdminAction(
    adminUserId,
    'update_user_tier',
    'profiles',
    targetUserId,
    { new_tier: newTier }
  );

  return true;
}

/**
 * Search users by email
 */
export async function searchUsersByEmail(query: string) {
  const supabase = await createServiceClient();

  // Get all auth users (we need service role for this)
  const { data: authUsers } = await supabase.auth.admin.listUsers();

  // Filter by email
  const matchingUsers = authUsers.users.filter(user =>
    user.email?.toLowerCase().includes(query.toLowerCase())
  );

  // Get profile data for matching users
  const userIds = matchingUsers.map(u => u.id);
  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('user_id', userIds);

  return matchingUsers.map(authUser => {
    const profile = profiles?.find(p => p.user_id === authUser.id);
    return {
      user_id: authUser.id,
      email: authUser.email,
      display_name: profile?.display_name,
      subscription_tier: profile?.subscription_tier || 'free',
      role: profile?.role || 'user',
      created_at: authUser.created_at,
    };
  });
}
