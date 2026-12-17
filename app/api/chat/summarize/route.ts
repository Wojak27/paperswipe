import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLLM, ProjectContext } from '@/lib/llm/gemini';
import { createChatCompletion } from '@/lib/llm/openai-compatible';
import { selectedChatConfig } from '@/lib/ai/chat-models';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { messages, projectContext, modelId } = await req.json() as {
      messages: Array<{ role: string; content: string }>;
      projectContext?: ProjectContext;
      modelId?: string;
    };

    if (!messages || messages.length === 0) {
      return NextResponse.json({ error: 'Messages are required' }, { status: 400 });
    }

    // Build a conversation transcript for summarization
    const transcript = messages
      .map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const systemPrompt = `Summarize this research conversation into a concise paragraph (max 300 words). Preserve: key findings discussed, paper references mentioned, decisions made, and any open questions. This summary will be used as context for a fresh conversation, so include enough detail to continue the discussion.${
      projectContext ? `\n\nCollection: "${projectContext.projectName}" with ${projectContext.papers.length} papers.` : ''
    }`;

    const conversation = `Conversation to summarize:\n\n${transcript}`;

    const config = await selectedChatConfig(modelId, 'summarize');
    if (!config) return NextResponse.json({ error: 'Model unavailable' }, { status: 400 });
    if (config.adapter === 'gemini') {
      const result = await getGeminiLLM(config.apiKey, config.model).chat([], `${systemPrompt}\n\n---\n\n${conversation}`);
      return NextResponse.json({ summary: result.text });
    }

    const result = await createChatCompletion(
      config,
      [{ role: 'system', content: systemPrompt }, { role: 'user', content: conversation }],
      { temperature: 0.3, maxTokens: 1024 }
    );
    return NextResponse.json({ summary: result.text });
  } catch (error) {
    console.error('[ChatSummarize] Provider request failed');
    return NextResponse.json(
      { error: 'Failed to summarize' },
      { status: 500 }
    );
  }
}
