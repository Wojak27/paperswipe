import { createClient, type User } from '@supabase/supabase-js';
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

  const { data: listData, error: usersError } = await supabase.auth.admin.listUsers({page, perPage: pageSize});

  if (usersError) {
    throw usersError;
  }

  const authUsers = listData.users;
  // listUsers reports the size of the whole user base alongside the page.
  // (Counting the current page made totalPages always 1.)
  const total = (listData as { total?: number }).total ?? authUsers.length;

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
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function searchUsersByEmail(email: string) {
    const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // listUsers() only returns one page (50 users by default), so walk all pages.
  const PER_PAGE = 1000;
  const MAX_PAGES = 100;
  const needle = email.trim().toLowerCase();
  const filteredUsers: User[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data, error: usersError } = await supabase.auth.admin.listUsers({ page, perPage: PER_PAGE });

    if (usersError) {
      throw usersError;
    }

    filteredUsers.push(...data.users.filter(u => u.email?.toLowerCase().includes(needle)));
    if (data.users.length < PER_PAGE) break;
  }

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
