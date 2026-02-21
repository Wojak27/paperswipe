import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLLM, ProjectContext } from '@/lib/llm/gemini';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { messages, projectContext } = await req.json() as {
      messages: Array<{ role: string; content: string }>;
      projectContext?: ProjectContext;
    };

    if (!messages || messages.length === 0) {
      return NextResponse.json({ error: 'Messages are required' }, { status: 400 });
    }

    // Build a conversation transcript for summarization
    const transcript = messages
      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const systemPrompt = `Summarize this research conversation into a concise paragraph (max 300 words). Preserve: key findings discussed, paper references mentioned, decisions made, and any open questions. This summary will be used as context for a fresh conversation, so include enough detail to continue the discussion.${
      projectContext ? `\n\nProject: "${projectContext.projectName}" with ${projectContext.papers.length} papers.` : ''
    }`;

    const llm = getGeminiLLM();
    const result = await llm.chat(
      [],
      `${systemPrompt}\n\n---\n\nConversation to summarize:\n\n${transcript}`,
    );

    return NextResponse.json({ summary: result.text });
  } catch (error) {
    console.error('[ChatSummarize] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to summarize' },
      { status: 500 }
    );
  }
}
