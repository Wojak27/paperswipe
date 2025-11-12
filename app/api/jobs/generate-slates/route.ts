import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';

/**
 * Daily Slate Generation Cron Job
 *
 * Runs daily to pre-compute personalized feeds for all users.
 * Generates slates for three modes: new, relevant, smart.
 *
 * Vercel cron: Protected by CRON_SECRET header
 */

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = await createClient();
  const today = new Date().toISOString().split('T')[0];

  console.log(`[Slate Generation] Starting for date: ${today}`);

  try {
    // Get all active users (those who have interacted in last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const { data: activeUsers, error: usersError } = await supabase
      .from('interactions')
      .select('user_id')
      .gte('created_at', thirtyDaysAgo)
      .order('user_id');

    if (usersError) {
      console.error('[Slate Generation] Error fetching users:', usersError);
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    // Get unique user IDs
    const uniqueUserIds = [...new Set(activeUsers.map(u => u.user_id))];
    console.log(`[Slate Generation] Processing ${uniqueUserIds.length} active users`);

    let successCount = 0;
    let errorCount = 0;

    // Process users in batches to avoid memory issues
    const batchSize = 10;
    for (let i = 0; i < uniqueUserIds.length; i += batchSize) {
      const batch = uniqueUserIds.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (userId) => {
          try {
            await generateAndStoreSlates(userId, today, supabase);
            successCount++;
          } catch (error) {
            console.error(`[Slate Generation] Error for user ${userId}:`, error);
            errorCount++;
          }
        })
      );

      // Log progress
      if ((i + batchSize) % 100 === 0) {
        console.log(`[Slate Generation] Processed ${Math.min(i + batchSize, uniqueUserIds.length)}/${uniqueUserIds.length} users`);
      }
    }

    console.log(`[Slate Generation] Complete. Success: ${successCount}, Errors: ${errorCount}`);

    return NextResponse.json({
      success: true,
      date: today,
      usersProcessed: successCount,
      errors: errorCount,
    });
  } catch (error) {
    console.error('[Slate Generation] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error', message: String(error) },
      { status: 500 }
    );
  }
}
