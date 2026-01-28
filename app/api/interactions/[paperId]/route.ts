import { createClientFromRequest } from '@/lib/supabase/server';
import { NextRequest, NextResponse } from 'next/server';

/**
 * Extract short OpenAlex ID from full URL or return as-is if already short
 */
function extractShortId(id: string): string {
  return id.replace(/^https:\/\/openalex\.org\//, '');
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ paperId: string }> }
) {
  const supabase = await createClientFromRequest(request);
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { action: null },
      { status: 200 }
    );
  }

  const { paperId } = await params;
  const shortId = extractShortId(paperId);

  const { data: interaction } = await supabase
    .from('work_interactions')
    .select('action')
    .eq('user_id', user.id)
    .eq('work_id', shortId)
    .single();

  return NextResponse.json({
    action: interaction?.action || null,
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ paperId: string }> }
) {
  const supabase = await createClientFromRequest(request);

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const { paperId } = await params;
  const shortId = extractShortId(paperId);

  // Get the interaction before deleting to update quota
  const { data: interaction, error: fetchError } = await supabase
    .from('work_interactions')
    .select('action')
    .eq('user_id', user.id)
    .eq('work_id', shortId)
    .single();

  if (fetchError || !interaction) {
    return NextResponse.json(
      { error: 'Interaction not found' },
      { status: 404 }
    );
  }

  // Delete the interaction
  const { error: deleteError } = await supabase
    .from('work_interactions')
    .delete()
    .eq('user_id', user.id)
    .eq('work_id', shortId);

  if (deleteError) {
    console.error('Error deleting interaction:', deleteError);
    return NextResponse.json(
      { error: 'Failed to delete interaction' },
      { status: 500 }
    );
  }

  // Fetch updated quota
  const { data: quotaData } = await supabase.rpc('get_user_quota', {
    p_user_id: user.id
  });

  return NextResponse.json({
    success: true,
    action: interaction.action,
    quota: quotaData || { rights_used: 0, bookmarks_used: 0, subscription_tier: 'free' }
  });
}
