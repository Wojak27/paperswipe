import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to check what slates exist in the database
 */
export async function GET() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const today = new Date().toISOString().split('T')[0];

  // Check slates in database
  const { data: slates, error } = await supabase
    .from('user_slates')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', today);

  // Check all slates for any date
  const { data: allSlates, count } = await supabase
    .from('user_slates')
    .select('*', { count: 'exact' })
    .eq('user_id', user.id);

  return NextResponse.json({
    userId: user.id,
    today,
    todaysSlates: slates?.map(s => ({
      mode: s.mode,
      paperCount: s.paper_ids?.length || 0,
      createdAt: s.created_at,
    })) || [],
    totalSlatesEver: count || 0,
    allSlates: allSlates?.map(s => ({
      date: s.date,
      mode: s.mode,
      paperCount: s.paper_ids?.length || 0,
      createdAt: s.created_at,
    })) || [],
    error: error?.message,
  });
}
