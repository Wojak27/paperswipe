import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';

// This function uses the service_role key to bypass RLS and avoid infinite recursion
export async function isAdmin(userId: string): Promise<boolean> {
  if (!userId) {
    return false;
  }

  // We need to use the service_role key to bypass RLS policies
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error checking admin status:', error);
    return false;
  }

  return data?.role === 'admin';
}

export async function requireAdmin(): Promise<string> {
    const supabase = await createServerClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        throw new Error('User not found');
    }

    const userIsAdmin = await isAdmin(user.id);
    if (!userIsAdmin) {
        throw new Error('User is not an admin');
    }

    return user.id;
}

export async function logAdminAction(
  adminUserId: string,
  action: string,
  targetTable?: string,
  targetId?: string,
  details?: any
) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { error } = await supabase.from('admin_audit_log').insert({
    admin_user_id: adminUserId,
    action,
    target_table: targetTable,
    target_id: targetId,
    details,
  });

  if (error) {
    console.error('Error logging admin action:', error);
  }
}

export async function getAllUsers(page: number, pageSize: number) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: { users: authUsers }, error: usersError } = await supabase.auth.admin.listUsers({page, perPage: pageSize});

  if (usersError) {
    throw usersError;
  }

  const userIds = authUsers.map(u => u.id);

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('user_id, role, subscription_tier, created_at')
    .in('user_id', userIds);

  if (profilesError) {
    throw profilesError;
  }

  const users = authUsers.map(user => {
    const profile = profiles.find(p => p.user_id === user.id);
    return {
      ...user,
      ...profile
    }
  });

  return {
    users,
    total: authUsers.length,
    page,
    pageSize,
    totalPages: Math.ceil(authUsers.length / pageSize),
  };
}

export async function searchUsersByEmail(email: string) {
    const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: { users: authUsers }, error: usersError } = await supabase.auth.admin.listUsers();

  if (usersError) {
    throw usersError;
  }

  const filteredUsers = authUsers.filter(u => u.email?.includes(email));

  const userIds = filteredUsers.map(u => u.id);

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('user_id, role, subscription_tier, created_at')
    .in('user_id', userIds);

  if (profilesError) {
    throw profilesError;
  }

  const users = filteredUsers.map(user => {
    const profile = profiles.find(p => p.user_id === user.id);
    return {
      ...user,
      ...profile
    }
  });

  return users;
}
