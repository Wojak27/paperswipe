import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ count: 0 }, { status: 200 });
  }

  // Calculate 24 hours ago
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // Count hot interactions from the last 24 hours
  const { count, error } = await supabase
    .from('work_interactions')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('action', 'hot')
    .gte('created_at', twentyFourHoursAgo);

  if (error) {
    console.error('Error fetching hot count:', error);
    return NextResponse.json({ count: 0 }, { status: 200 });
  }

  return NextResponse.json({ count: count || 0 });
}
