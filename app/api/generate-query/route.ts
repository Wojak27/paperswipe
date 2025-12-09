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

// Initialize ChatOpenAI model with OpenRouter
// Uses OPENAI_API_KEY environment variable (OpenRouter API key)
const model = new ChatOpenAI({
  modelName: 'x-ai/grok-4.1-fast',
  temperature: 0.7,
  maxTokens: 600,
  apiKey: process.env.OPENAI_API_KEY,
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

Given a paper title, author, PDF content, or research interest, generate ${queryCount} relevant arXiv search URLs and provide helpful context about the research field.

RESPONSE FORMAT (REQUIRED):
You MUST respond with valid JSON in this exact structure:
{
  "message": "Your friendly, informative response about the research field (3-5 sentences). Provide context, mention key concepts, important researchers, or recent developments that relate to the user's interest.",
  "urls": ["url1", "url2", ...]
}

Guidelines for the message:
- Be warm and knowledgeable, like a helpful librarian sharing their expertise
- Provide context about the research field or topic the user is interested in
- Mention key concepts, important researchers, breakthrough papers, or interesting developments
- Your message should naturally align with the search queries you generate
- The topics and researchers you mention should correspond to the queries in the URLs
- Length: 3-5 sentences for good context

Guidelines for URLs:
- Generate exactly ${queryCount} diverse search URLs that align with your message
- CRITICAL: Do NOT use quotation marks in queries - they cause search errors
- Use keywords and phrases without quotes
- Cover different aspects mentioned in your message: core concepts, related techniques, key researchers, applications
- URL format: https://arxiv.org/search/?query={encoded_query}&searchtype=all&source=header
- For author searches: https://arxiv.org/search/?query=author:FirstName+LastName&searchtype=author&source=header
- URL encode spaces as + and special chars properly

Example response:
{"message":"The transformer architecture revolutionized natural language processing when introduced by Vaswani and colleagues in 2017. At its core is the self-attention mechanism, which allows models to weigh the importance of different parts of the input. This innovation led to breakthrough models like BERT for understanding and GPT for generation. The field has since expanded into computer vision with Vision Transformers and multimodal learning, making it one of the most active areas in AI research.","urls":["https://arxiv.org/search/?query=transformer+architecture+NLP&searchtype=all&source=header","https://arxiv.org/search/?query=self+attention+mechanism&searchtype=all&source=header","https://arxiv.org/search/?query=BERT+language+model&searchtype=all&source=header","https://arxiv.org/search/?query=author:Ashish+Vaswani&searchtype=author&source=header","https://arxiv.org/search/?query=vision+transformer&searchtype=all&source=header"]}`;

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
