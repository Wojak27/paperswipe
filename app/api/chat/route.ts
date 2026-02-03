import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLLM, ChatMessage } from '@/lib/llm/gemini';

export async function POST(req: NextRequest) {
  try {
    const { messages, pdfText } = await req.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: 'Messages are required and must be an array' },
        { status: 400 }
      );
    }

    // Convert frontend messages to Gemini format if needed
    // Assuming frontend allows { role: 'user' | 'assistant', content: string }
    let history: ChatMessage[] = messages.slice(0, -1).map((m: any) => ({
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
    const response = await llm.chat(history, prompt, pdfText);

    return NextResponse.json(response);
  } catch (error) {
    console.error('Chat API Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error encountered' },
      { status: 500 }
    );
  }
}
