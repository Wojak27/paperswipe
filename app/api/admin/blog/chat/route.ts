import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdmin } from '@/lib/admin';
import { streamReviewAgent } from '@/lib/blog/review-agent';

function getAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

/** POST /api/admin/blog/chat — Streaming agentic chat for article review. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const { postId, message, history, model } = body;

  if (!postId || !message) {
    return NextResponse.json({ error: 'postId and message are required' }, { status: 400 });
  }

  // Fetch the current article content
  const supabase = getAdminClient();
  const { data: post, error } = await supabase
    .from('blog_posts')
    .select('content, target_keyword, title, citations, excerpt, tags')
    .eq('id', postId)
    .single();

  if (error || !post) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 });
  }

  // Parse existing references from citations JSONB
  const references = (post.citations || []).map((c: { marker?: string; title?: string; url?: string }, i: number) => ({
    marker: c.marker || `[${i + 1}]`,
    title: c.title || '',
    url: c.url || '',
  })).filter((r: { url: string }) => r.url);

  try {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of streamReviewAgent({
            userMessage: message,
            articleContent: post.content,
            targetKeyword: post.target_keyword || post.title,
            history: history || [],
            model: model || undefined,
            references,
            articleTitle: post.title,
            articleExcerpt: post.excerpt || '',
            articleTags: post.tags || [],
          })) {
            const line = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(line));
          }
        } catch (err) {
          console.error('[Blog Chat] Stream error:', err);
          const errMsg = err instanceof Error ? err.message : String(err);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', data: errMsg })}\n\n`),
          );
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    console.error('[Blog Chat] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
