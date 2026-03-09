import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/admin';

export const runtime = 'nodejs';

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

interface UserRow {
  email: string;
  display_name: string | null;
  subscription_tier: string;
  role: string;
  created_at: string;
}

async function fetchFilteredUsers(params: {
  tiers?: string[];
  roles?: string[];
  since?: string;
}): Promise<UserRow[]> {
  const supabase = getAdminClient();

  // Supabase listUsers paginates at 1000 max — collect all pages
  const allAuthUsers: { id: string; email?: string; created_at: string }[] = [];
  let page = 1;
  while (true) {
    const { data: { users }, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw error;
    if (!users || users.length === 0) break;
    allAuthUsers.push(...users);
    if (users.length < 1000) break;
    page++;
  }

  const userIds = allAuthUsers.map((u) => u.id);
  if (userIds.length === 0) return [];

  // Fetch profiles in batches of 500 (Supabase IN limit)
  const allProfiles: { user_id: string; role: string; subscription_tier: string; created_at: string; display_name: string | null }[] = [];
  for (let i = 0; i < userIds.length; i += 500) {
    const batch = userIds.slice(i, i + 500);
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('user_id, role, subscription_tier, created_at, display_name')
      .in('user_id', batch);
    if (profilesError) throw profilesError;
    if (profiles) allProfiles.push(...profiles);
  }

  const profileMap = new Map(allProfiles.map((p) => [p.user_id, p]));

  // Merge and filter
  const rows: UserRow[] = [];
  for (const authUser of allAuthUsers) {
    const profile = profileMap.get(authUser.id);
    const tier = profile?.subscription_tier || 'free';
    const role = profile?.role || 'user';
    const createdAt = profile?.created_at || authUser.created_at;

    // Apply filters
    if (params.tiers && params.tiers.length > 0 && !params.tiers.includes(tier)) continue;
    if (params.roles && params.roles.length > 0 && !params.roles.includes(role)) continue;
    if (params.since && createdAt < params.since) continue;

    rows.push({
      email: authUser.email || '',
      display_name: profile?.display_name || null,
      subscription_tier: tier,
      role,
      created_at: createdAt,
    });
  }

  return rows;
}

function escapeCsvField(field: string): string {
  if (field.includes(',') || field.includes('"') || field.includes('\n')) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
}

function toCsv(rows: UserRow[]): string {
  const header = 'email,display_name,subscription_tier,role,created_at';
  const lines = rows.map((r) =>
    [
      escapeCsvField(r.email),
      escapeCsvField(r.display_name || ''),
      r.subscription_tier,
      r.role,
      r.created_at,
    ].join(','),
  );
  return [header, ...lines].join('\n');
}

/** GET /api/admin/users/export — Export users as CSV or return count */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = request.nextUrl.searchParams;
    const tierParam = searchParams.get('tier');
    const roleParam = searchParams.get('role');
    const since = searchParams.get('since') || undefined;
    const countOnly = searchParams.get('count') === 'true';

    const tiers = tierParam ? tierParam.split(',').filter(Boolean) : undefined;
    const roles = roleParam ? roleParam.split(',').filter(Boolean) : undefined;

    const users = await fetchFilteredUsers({ tiers, roles, since });

    if (countOnly) {
      return NextResponse.json({ count: users.length });
    }

    const csv = toCsv(users);
    const date = new Date().toISOString().split('T')[0];

    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="users-export-${date}.csv"`,
      },
    });
  } catch (error) {
    console.error('[Export Users] Error:', error);
    return NextResponse.json(
      { error: 'Failed to export users' },
      { status: 500 },
    );
  }
}
