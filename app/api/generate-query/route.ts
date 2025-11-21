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
  maxTokens: 600,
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

    const systemPrompt = `You are a friendly research assistant that helps users discover academic papers on arXiv.

Given a paper title, author, PDF content, or research interest, have a brief conversation and generate ${queryCount} arXiv search URLs.

RESPONSE FORMAT (REQUIRED):
You MUST respond with valid JSON in this exact structure:
{
  "message": "Your friendly, conversational response here (2-3 sentences max). Briefly explain what you understood and what kinds of papers you're searching for.",
  "urls": ["url1", "url2", ...]
}

Guidelines for the message:
- Be warm and helpful, like a knowledgeable librarian
- Briefly acknowledge what the user is looking for
- Mention 1-2 interesting search angles you're taking
- End with a question asking if they'd like to refine or adjust the search (e.g., "Want me to focus on a specific aspect?" or "Should I narrow down to a particular time period or author?")
- Keep it concise (2-4 sentences)

Guidelines for URLs:
- Generate exactly ${queryCount} diverse search URLs
- Use different strategies: exact titles, authors, keywords, related concepts
- URL format: https://arxiv.org/search/?query={encoded_query}&searchtype={all|author}&source=header
- URL encode spaces as + and special chars properly

Example response:
{"message":"Great choice! The transformer architecture revolutionized NLP. I'll search for the original paper, key authors like Vaswani, and related work on attention mechanisms. Would you like me to focus on a specific application area like vision or speech?","urls":["https://arxiv.org/search/?query=%22Attention+is+All+You+Need%22&searchtype=all&source=header","https://arxiv.org/search/?query=transformer+model&searchtype=all&source=header","https://arxiv.org/search/?query=author:%22Ashish+Vaswani%22&searchtype=author&source=header"]}`;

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

    // Parse JSON response with message and urls
    let urls: string[] = [];
    let friendlyMessage = 'Here are some papers you might like:';

    try {
      // Try to parse as JSON object with message and urls
      const parsed = JSON.parse(content.trim());

      if (parsed && typeof parsed === 'object') {
        // New format: { message: string, urls: string[] }
        if (parsed.message && typeof parsed.message === 'string') {
          friendlyMessage = parsed.message;
        }
        if (Array.isArray(parsed.urls)) {
          urls = parsed.urls.filter((u: unknown) => typeof u === 'string').slice(0, 10);
        } else if (Array.isArray(parsed)) {
          // Old format: just an array of URLs
          urls = parsed.filter((u: unknown) => typeof u === 'string').slice(0, 10);
        }
        console.log('[Generate Query] Successfully parsed response with', urls.length, 'URLs');
      } else {
        throw new Error('Response is not a valid JSON object');
      }
    } catch (parseError) {
      console.error('[Generate Query] Failed to parse JSON, trying fallback:', parseError);

      // Fallback: look for URLs in the response
      const urlRegex = /https:\/\/arxiv\.org\/search\/[^\s"'\]]+/g;
      const matches = content.match(urlRegex);
      if (matches && matches.length > 0) {
        urls = matches.slice(0, 10);
        console.log('[Generate Query] Extracted', urls.length, 'URLs via regex');

        // Try to extract a message from the content before the URLs
        const firstUrlIndex = content.indexOf('https://arxiv.org');
        if (firstUrlIndex > 20) {
          const possibleMessage = content.substring(0, firstUrlIndex).trim();
          if (possibleMessage.length > 10 && possibleMessage.length < 500) {
            friendlyMessage = possibleMessage.replace(/[\[\{"\n]/g, '').trim();
          }
        }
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
