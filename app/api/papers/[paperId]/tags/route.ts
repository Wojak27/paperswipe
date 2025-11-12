import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'edge';

/**
 * GET /api/papers/[paperId]/tags
 * Get all tags assigned to a paper by the current user
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { paperId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { paperId } = params;

    // Fetch paper tags with tag details
    const { data: paperTags, error } = await supabase
      .from('paper_tags')
      .select(`
        *,
        tag:user_tags(*)
      `)
      .eq('user_id', user.id)
      .eq('paper_id', paperId)
      .order('added_at', { ascending: false });

    if (error) {
      console.error('Error fetching paper tags:', error);
      return NextResponse.json(
        { error: 'Failed to fetch tags' },
        { status: 500 }
      );
    }

    // Extract just the tags
    const tags = paperTags?.map(pt => pt.tag).filter(Boolean) || [];

    return NextResponse.json({ tags });
  } catch (error) {
    console.error('Error in GET /api/papers/[paperId]/tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/papers/[paperId]/tags
 * Add tag(s) to a paper
 * Body: { tagIds: string[] } or { tagId: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { paperId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { paperId } = params;
    const body = await request.json();

    // Support both single tagId and array of tagIds
    let tagIds: string[] = [];
    if (body.tagId) {
      tagIds = [body.tagId];
    } else if (body.tagIds && Array.isArray(body.tagIds)) {
      tagIds = body.tagIds;
    } else {
      return NextResponse.json(
        { error: 'tagId or tagIds is required' },
        { status: 400 }
      );
    }

    if (tagIds.length === 0) {
      return NextResponse.json(
        { error: 'At least one tag ID is required' },
        { status: 400 }
      );
    }

    // Verify paper exists
    const { data: paper, error: paperError } = await supabase
      .from('papers')
      .select('id')
      .eq('id', paperId)
      .single();

    if (paperError || !paper) {
      return NextResponse.json(
        { error: 'Paper not found' },
        { status: 404 }
      );
    }

    // Verify all tags belong to the user
    const { data: tags, error: tagsError } = await supabase
      .from('user_tags')
      .select('id')
      .eq('user_id', user.id)
      .in('id', tagIds);

    if (tagsError || !tags || tags.length !== tagIds.length) {
      return NextResponse.json(
        { error: 'One or more tags not found' },
        { status: 404 }
      );
    }

    // Insert paper_tags entries (upsert to handle duplicates)
    const paperTags = tagIds.map(tagId => ({
      user_id: user.id,
      paper_id: paperId,
      tag_id: tagId,
    }));

    const { error: insertError } = await supabase
      .from('paper_tags')
      .upsert(paperTags, {
        onConflict: 'user_id,paper_id,tag_id',
        ignoreDuplicates: true
      });

    if (insertError) {
      console.error('Error adding tags to paper:', insertError);
      return NextResponse.json(
        { error: 'Failed to add tags' },
        { status: 500 }
      );
    }

    // Auto-create category tags for this paper
    await supabase.rpc('ensure_category_tags_for_paper', {
      p_user_id: user.id,
      p_paper_id: paperId
    });

    // Fetch updated tags
    const { data: updatedTags } = await supabase
      .from('paper_tags')
      .select(`
        *,
        tag:user_tags(*)
      `)
      .eq('user_id', user.id)
      .eq('paper_id', paperId);

    const tags_list = updatedTags?.map(pt => pt.tag).filter(Boolean) || [];

    return NextResponse.json({ tags: tags_list }, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/papers/[paperId]/tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/papers/[paperId]/tags
 * Remove tag(s) from a paper
 * Query params: ?tagId=xxx or Body: { tagIds: string[] }
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { paperId: string } }
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { paperId } = params;
    const url = new URL(request.url);
    const tagIdParam = url.searchParams.get('tagId');

    let tagIds: string[] = [];

    // Try query param first
    if (tagIdParam) {
      tagIds = [tagIdParam];
    } else {
      // Try body
      try {
        const body = await request.json();
        if (body.tagIds && Array.isArray(body.tagIds)) {
          tagIds = body.tagIds;
        } else if (body.tagId) {
          tagIds = [body.tagId];
        }
      } catch {
        // Empty body is ok if tagId in query
      }
    }

    if (tagIds.length === 0) {
      return NextResponse.json(
        { error: 'tagId query param or tagIds in body is required' },
        { status: 400 }
      );
    }

    // Delete the paper_tags entries
    const { error: deleteError } = await supabase
      .from('paper_tags')
      .delete()
      .eq('user_id', user.id)
      .eq('paper_id', paperId)
      .in('tag_id', tagIds);

    if (deleteError) {
      console.error('Error removing tags from paper:', deleteError);
      return NextResponse.json(
        { error: 'Failed to remove tags' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in DELETE /api/papers/[paperId]/tags:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
