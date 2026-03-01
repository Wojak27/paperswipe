import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** POST /api/admin/blog/posts/[id]/publish — Publish a blog post + trigger ISR. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;
  const supabase = getAdminClient();

  // Get the post first to get the slug
  const { data: post, error: fetchError } = await supabase
    .from('blog_posts')
    .select('slug, status')
    .eq('id', id)
    .single();

  if (fetchError || !post) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  }

  // Update status to published
  const { data, error } = await supabase
    .from('blog_posts')
    .update({
      status: 'published',
      published_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Trigger ISR revalidation for the blog post and listings
  try {
    revalidatePath(`/blog/${post.slug}`);
    revalidatePath('/blog');
    revalidatePath('/sitemap.xml');
  } catch (e) {
    console.error('[Publish] Revalidation error:', e);
  }

  // Update keyword status if linked
  if (data.keyword_id) {
    await supabase
      .from('blog_keywords')
      .update({ status: 'published' })
      .eq('id', data.keyword_id);
  }

  return NextResponse.json({ post: data });
}
