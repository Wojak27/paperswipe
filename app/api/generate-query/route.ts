/**
 * Generate arXiv Query from Natural Language
 *
 * POST /api/generate-query
 * Takes a user's natural language description and generates arXiv search queries
 */

import { NextRequest, NextResponse } from 'next/server';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage, AIMessage } from '@langchain/core/messages';

export const runtime = 'edge';

const model = new ChatOpenAI({
  modelName: 'x-ai/grok-4.1-fast',
  temperature: 0.7,
  maxTokens: 300,
  configuration: {
    baseURL: 'https://openrouter.ai/api/v1',
  },
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, conversationHistory, numQueries = 10 } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    // Validate and constrain numQueries
    const queryCount = Math.min(Math.max(1, numQueries), 10);

    const systemPrompt = `You are an arXiv search generator that helps users discover academic papers.

Given a paper title, author, PDF content, or research interest, generate ${queryCount} arXiv search URLs.

CRITICAL: You MUST respond with ONLY a valid JSON array of arXiv search URLs. Nothing else.

Guidelines:
1. Generate exactly ${queryCount} diverse search URLs
2. Use different search strategies:
   - Paper titles (use quotes for exact match)
   - Author names (use author: prefix)
   - Technical terms and keywords
   - Related concepts and methods
   - Combinations (e.g., "BERT transformer")
3. URL format: https://arxiv.org/search/?query={encoded_query}&searchtype={all|author}&source=header
4. URL encode spaces as + and special chars properly

Example output (ONLY return JSON, no other text):
["https://arxiv.org/search/?query=%22Attention+is+All+You+Need%22&searchtype=all&source=header","https://arxiv.org/search/?query=transformer+model&searchtype=all&source=header","https://arxiv.org/search/?query=author:%22Ashish+Vaswani%22&searchtype=author&source=header","https://arxiv.org/search/?query=self-attention+mechanism&searchtype=all&source=header","https://arxiv.org/search/?query=author:%22Noam+Shazeer%22&searchtype=author&source=header","https://arxiv.org/search/?query=BERT+transformer&searchtype=all&source=header","https://arxiv.org/search/?query=author:%22Illia+Polosukhin%22&searchtype=author&source=header","https://arxiv.org/search/?query=transformer+architecture+seq2seq&searchtype=all&source=header","https://arxiv.org/search/?query=GPT+transformer+language+model&searchtype=all&source=header","https://arxiv.org/search/?query=Vision+Transformer+ViT&searchtype=all&source=header"]`;

    const messages: (SystemMessage | HumanMessage | AIMessage)[] = [
      new SystemMessage(systemPrompt),
    ];

    // Add conversation history if provided
    if (conversationHistory && Array.isArray(conversationHistory)) {
      conversationHistory.forEach((msg: { role: string; content: string }) => {
        if (msg.role === 'user') {
          messages.push(new HumanMessage(msg.content));
        } else if (msg.role === 'assistant') {
          messages.push(new AIMessage(msg.content));
        }
      });
    }

    // Add current message
    messages.push(new HumanMessage(message));

    const response = await model.invoke(messages);
    const content = response.content.toString();

    console.log('[Generate Query] AI Response:', content);

    // Parse JSON array of URLs
    let urls: string[] = [];
    let friendlyMessage = 'Here are some papers you might like:';

    try {
      // Try to parse as JSON array
      const parsed = JSON.parse(content.trim());
      if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) {
        urls = parsed.slice(0, 10); // Limit to 10 URLs
        console.log('[Generate Query] Successfully parsed', urls.length, 'URLs');
      } else {
        throw new Error('Response is not an array of strings');
      }
    } catch (parseError) {
      console.error('[Generate Query] Failed to parse JSON, trying fallback:', parseError);

      // Fallback: look for URLs in the response
      const urlRegex = /https:\/\/arxiv\.org\/search\/[^\s"'\]]+/g;
      const matches = content.match(urlRegex);
      if (matches && matches.length > 0) {
        urls = matches.slice(0, 10);
        console.log('[Generate Query] Extracted', urls.length, 'URLs via regex');
      } else {
        // Last resort: return a default message
        friendlyMessage = 'I had trouble generating search URLs. Please try rephrasing your request or being more specific about the papers you\'re interested in.';
      }
    }

    return NextResponse.json({
      message: friendlyMessage,
      urls: urls.length > 0 ? urls : null,
      hasUrls: urls.length > 0,
    });

  } catch (error) {
    console.error('[Generate Query] Error:', error);
    return NextResponse.json(
      {
        error: 'Failed to generate query',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
