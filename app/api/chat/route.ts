import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLLM, ChatMessage, ProjectContext } from '@/lib/llm/gemini';

export async function POST(req: NextRequest) {
  try {
    const { messages, pdfText, projectContext } = await req.json() as {
      messages: { role: string; content: string }[];
      pdfText?: string;
      projectContext?: ProjectContext;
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

    const llm = getGeminiLLM();
    // Return a streaming response
    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          const generator = llm.chatStream(history, prompt, pdfText, projectContext);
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
