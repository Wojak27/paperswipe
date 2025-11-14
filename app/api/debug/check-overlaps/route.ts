import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Debug endpoint to check overlap between slate and excluded papers
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode') || 'new';
  const today = new Date().toISOString().split('T')[0];

  // Get today's slate
  const { data: slate } = await supabase
    .from('user_slates')
    .select('paper_ids')
    .eq('user_id', user.id)
    .eq('date', today)
    .eq('mode', mode)
    .single();

  if (!slate) {
    return NextResponse.json({ error: 'No slate found' }, { status: 404 });
  }

  // Get all interactions
  const { data: allInteractions } = await supabase
    .from('interactions')
    .select('paper_id, action, created_at')
    .eq('user_id', user.id);

  // Get interactions by action type
  const hotPapers = new Set(
    allInteractions?.filter(i => i.action === 'hot').map(i => i.paper_id) || []
  );
  const bookmarkPapers = new Set(
    allInteractions?.filter(i => i.action === 'bookmark').map(i => i.paper_id) || []
  );
  const skipPapers = new Set(
    allInteractions?.filter(i => i.action === 'skip').map(i => i.paper_id) || []
  );

  const allInteractedPapers = new Set([
    ...hotPapers,
    ...bookmarkPapers,
    ...skipPapers,
  ]);

  // Check overlaps
  const slatePapers = new Set(slate.paper_ids);
  const overlapWithHot = slate.paper_ids.filter((id: string) => hotPapers.has(id));
  const overlapWithBookmark = slate.paper_ids.filter((id: string) => bookmarkPapers.has(id));
  const overlapWithSkip = slate.paper_ids.filter((id: string) => skipPapers.has(id));
  const overlapWithAll = slate.paper_ids.filter((id: string) => allInteractedPapers.has(id));
  const remaining = slate.paper_ids.filter((id: string) => !allInteractedPapers.has(id));

  return NextResponse.json({
    mode,
    slate: {
      total: slate.paper_ids.length,
      firstFew: slate.paper_ids.slice(0, 5),
    },
    interactions: {
      hot: hotPapers.size,
      bookmark: bookmarkPapers.size,
      skip: skipPapers.size,
      total: allInteractedPapers.size,
    },
    overlaps: {
      withHot: overlapWithHot.length,
      withBookmark: overlapWithBookmark.length,
      withSkip: overlapWithSkip.length,
      withAnyInteraction: overlapWithAll.length,
    },
    remainingAfterFiltering: {
      count: remaining.length,
      papers: remaining.slice(0, 10),
    },
  });
}
