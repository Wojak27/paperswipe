import { NextRequest, NextResponse } from 'next/server';
import { AIConfigError } from '@/lib/ai/config';
import { selectedChatConfig } from '@/lib/ai/chat-models';
import { compatibleAgent } from '@/lib/llm/compatible-agent';
import { LLMRequestError } from '@/lib/llm/openai-compatible';
import { similarPapers, validSeeds } from '@/lib/llm/similar-papers';
import { searchLiterature } from '@/lib/llm/literature-search';
import { getGeminiLLM, ChatMessage, ProjectContext, ToolHandlers } from '@/lib/llm/gemini';
import { createClient, getAdminClient } from '@/lib/supabase/server';
import { writeNoteContent, projectNotePath } from '@/lib/note-storage';

export async function POST(req: NextRequest) {
  try {
    // Every call spends LLM credits, so the route is for signed-in users only.
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { messages, pdfText, projectContext, projectId, agentMode, literatureSearch, modelId, similar } = await req.json() as {
      messages: { role: string; content: string }[];
      pdfText?: string;
      projectContext?: ProjectContext;
      projectId?: string;
      agentMode?: boolean;
      literatureSearch?: boolean;
      modelId?: string;
      similar?: unknown;
    };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: 'Messages are required and must be an array' },
        { status: 400 }
      );
    }

    if (similar !== undefined) {
      if (!validSeeds(similar)) return NextResponse.json({ error: 'Invalid paper search terms' }, { status: 400 });
      return new Response(await similarPapers(similar, supabase), {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    // Convert frontend messages to Gemini format if needed
    // Assuming frontend allows { role: 'user' | 'assistant', content: string }
    const history: ChatMessage[] = messages.slice(0, -1).map((m: any) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    // Gemini requires history to start with user. Remove leading model messages (like welcome msg).
    while (history.length > 0 && history[0].role === 'model') {
       history.shift();
    }

    const lastMessage = messages[messages.length - 1];
    const prompt = lastMessage.content;

    // Build tool handlers if we have a project context
    let toolHandlers: ToolHandlers | undefined;
    if (projectId) {
      // The tool below writes with the service-role client, which bypasses RLS,
      // so ownership of the project has to be established here first.
      const { data: project } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .eq('user_id', user.id)
        .single();

      if (!project) {
        return NextResponse.json({ error: 'Project not found' }, { status: 404 });
      }

      {
        toolHandlers = {
          saveNote: async (title: string, content: string) => {
            try {
              const admin = getAdminClient();

              // Insert row without content
              const { data: note, error } = await admin
                .from('project_notes')
                .insert({
                  project_id: projectId,
                  user_id: user.id,
                  title,
                })
                .select('id')
                .single();

              if (error) {
                console.error('[Chat] Error saving note:', error);
                return { success: false, error: 'Failed to save note' };
              }

              // Write content to storage
              if (content) {
                const storagePath = projectNotePath(user.id, note.id);
                await writeNoteContent(storagePath, content);
                await admin
                  .from('project_notes')
                  .update({ storage_path: storagePath })
                  .eq('id', note.id);
              }

              return { success: true };
            } catch (err) {
              console.error('[Chat] Error saving note:', err);
              return { success: false, error: 'Failed to save note' };
            }
          },
        };
      }
    }

    if (agentMode && literatureSearch === true) {
      toolHandlers = { ...toolHandlers, searchLiterature: query => searchLiterature(query, supabase) };
    }

    const config = await selectedChatConfig(modelId, 'chat');
    if (!config) return NextResponse.json({ error: 'Model unavailable. Refresh and choose another model.' }, { status: 400 });
    // Return a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          const generator = config.adapter === 'gemini'
            ? getGeminiLLM(config.apiKey, config.model).chatStream(history, prompt, pdfText, projectContext, toolHandlers, agentMode)
            : compatibleAgent(config, history, prompt, pdfText, projectContext, toolHandlers, !!agentMode);
          for await (const chunk of generator) {
            controller.enqueue(encoder.encode(chunk));
          }
          controller.close();
        } catch (error) {
          const status = error instanceof LLMRequestError ? error.status : undefined;
          console.error('Chat provider failed', config.provider, status);
          controller.enqueue(encoder.encode(config.local
            ? 'The local research model is unavailable. Check that the model server is running and the configured model is installed.'
            : status === 402 ? 'The model provider is out of credits.' : 'Error generating response'));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked',
      },
    });

  } catch (error) {
    if (error instanceof AIConfigError) {
      return NextResponse.json({ error: 'Chat provider is not configured. Check the server AI settings.' }, { status: 503 });
    }
    console.error('Chat API request failed');
    return NextResponse.json({ error: 'Failed to process chat request' }, { status: 500 });
  }
}
