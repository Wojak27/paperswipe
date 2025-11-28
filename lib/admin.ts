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