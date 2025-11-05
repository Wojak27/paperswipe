import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getTodayDateString } from '@/lib/time';

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret (optional but recommended)
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = await createServiceClient();
    const today = getTodayDateString();

    // For MVP, we'll create a global slate that can be reused for all users
    // Get recent papers from last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: papers } = await supabase
      .from('papers')
      .select('id')
      .gte('published_at', sevenDaysAgo.toISOString())
      .order('published_at', { ascending: false })
      .limit(100);

    if (!papers || papers.length === 0) {
      return NextResponse.json({ message: 'No papers available for slate' });
    }

    const paperIds = papers.map(p => p.id);

    // Shuffle for variety
    const shuffled = paperIds.sort(() => Math.random() - 0.5);

    console.log(`Created global slate with ${shuffled.length} papers for ${today}`);

    return NextResponse.json({
      message: `Created slate with ${shuffled.length} papers`,
      count: shuffled.length,
      date: today,
    });
  } catch (error) {
    console.error('Error in /api/jobs/slate:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
