import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/admin';
import { getBlogLLM } from '@/lib/blog/content-llm';

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** POST /api/admin/blog/chat — Chat with MiniMax about a draft article. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { postId, message, history } = body;

  if (!postId || !message) {
    return NextResponse.json({ error: 'postId and message are required' }, { status: 400 });
  }

  // Fetch the current article content
  const supabase = getAdminClient();
  const { data: post, error } = await supabase
    .from('blog_posts')
    .select('content, target_keyword, title')
    .eq('id', postId)
    .single();

  if (error || !post) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  }

  try {
    const llm = getBlogLLM();
    const result = await llm.reviewChat(
      post.content,
      post.target_keyword || post.title,
      message,
      history || [],
    );

    // Parse suggested edits if present
    const suggestedEdits: { original: string; replacement: string }[] = [];
    const editRegex = /ORIGINAL:\s*(.+?)\nREPLACEMENT:\s*(.+?)(?:\n```|$)/g;
    let match;
    while ((match = editRegex.exec(result.content)) !== null) {
      suggestedEdits.push({
        original: match[1].trim(),
        replacement: match[2].trim(),
      });
    }

    return NextResponse.json({
      reply: result.content,
      suggestedEdits,
      tokens: result.tokens,
      cost: result.cost,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
