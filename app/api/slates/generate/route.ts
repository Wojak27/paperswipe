import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateAndStoreSlates } from '@/lib/slate-generator';

/**
 * On-demand slate generation endpoint
 * Triggered when a new user signs up or when a user needs fresh recommendations
 */
export async function POST() {
  try {
    const supabase = await createClient();

    // Verify user is authenticated
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const today = new Date().toISOString().split('T')[0];

    // Check if slate already exists for today
    const { data: existingSlate } = await supabase
      .from('user_slates')
      .select('date')
      .eq('user_id', user.id)
      .eq('date', today)
      .limit(1);

    if (existingSlate && existingSlate.length > 0) {
      return NextResponse.json({
        success: true,
        message: 'Slates already exist for today',
        alreadyExists: true,
      });
    }

    // Generate slates for the user
    console.log(`[Slate Generation API] Generating slates for user ${user.id}`);

    await generateAndStoreSlates(user.id, today, supabase);

    return NextResponse.json({
      success: true,
      message: 'Slates generated successfully',
      date: today,
    });
  } catch (error) {
    console.error('[Slate Generation API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate slates', message: String(error) },
      { status: 500 }
    );
  }
}
