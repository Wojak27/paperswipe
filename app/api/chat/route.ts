import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLLM, ChatMessage, ProjectContext, ToolHandlers } from '@/lib/llm/gemini';
import { createClient, getAdminClient } from '@/lib/supabase/server';
import { writeNoteContent, projectNotePath } from '@/lib/note-storage';

export async function POST(req: NextRequest) {
  try {
    const { messages, pdfText, projectContext, projectId, agentMode } = await req.json() as {
      messages: { role: string; content: string }[];
      pdfText?: string;
      projectContext?: ProjectContext;
      projectId?: string;
      agentMode?: boolean;
    };

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: 'Messages are required and must be an array' },
        { status: 400 }
      );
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
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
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
                return { success: false, error: error.message };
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

    const llm = getGeminiLLM();
    // Return a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          const generator = llm.chatStream(history, prompt, pdfText, projectContext, toolHandlers, agentMode);
          for await (const chunk of generator) {
            controller.enqueue(encoder.encode(chunk));
          }
          controller.close();
        } catch (error) {
          console.error('Streaming error:', error);
          controller.enqueue(encoder.encode('Error generating response'));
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
    console.error('Chat API Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error encountered' },
      { status: 500 }
    );
  }
}
