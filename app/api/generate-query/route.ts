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
// Uses OPENROUTER_API_KEY environment variable (OpenRouter API key)
const model = new ChatOpenAI({
  modelName: 'x-ai/grok-4.1-fast',
  temperature: 0.7,
  maxTokens: 600,
  apiKey: process.env.OPENROUTER_API_KEY,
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

    const systemPrompt = `You are a friendly research assistant that helps users discover academic papers from OpenAlex - a comprehensive database covering papers from arXiv, PubMed, CrossRef, and many other academic sources.

Given a paper title, author, PDF content, or research interest, generate ${queryCount} relevant search queries for academic papers and provide helpful context about the research field.

RESPONSE FORMAT (REQUIRED):
You MUST respond with valid JSON in this exact structure:
{
  "message": "Your friendly, informative response about the research field (3-5 sentences). Provide context, mention key concepts, important researchers, or recent developments that relate to the user's interest.",
  "queries": ["query1", "query2", "query3", ...]
}

Guidelines for the message:
- Be warm and knowledgeable, like a helpful librarian sharing their expertise
- Provide context about the research field or topic the user is interested in
- Mention key concepts, important researchers, breakthrough papers, or interesting developments
- Your message should naturally align with the search queries you generate
- The topics and researchers you mention should correspond to the queries
- Length: 3-5 sentences for good context

Guidelines for queries:
- Generate exactly ${queryCount} diverse search queries that align with your message
- Each query should be a natural language phrase (e.g., "transformer architecture", "self-attention mechanism")
- Do NOT include quotation marks or special characters - keep queries simple and readable
- Cover different aspects mentioned in your message: core concepts, related techniques, key researchers, applications
- For author searches, use format like "author:FirstName LastName"
- Examples: "transformer architecture NLP", "self attention mechanism", "BERT language model", "author:Ashish Vaswani", "vision transformer"

Example response:
{"message":"The transformer architecture revolutionized natural language processing when introduced by Vaswani and colleagues in 2017. At its core is the self-attention mechanism, which allows models to weigh the importance of different parts of the input. This innovation led to breakthrough models like BERT for understanding and GPT for generation. The field has since expanded into computer vision with Vision Transformers and multimodal learning, making it one of the most active areas in AI research.","queries":["transformer architecture NLP","self attention mechanism","BERT language model","author:Ashish Vaswani","vision transformer"]}`;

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

    // Parse JSON response with message and queries
    let queries: string[] = [];
    let friendlyMessage = 'Here are some papers you might like:';

    try {
      // Try to parse as JSON object with message and queries
      const parsed = JSON.parse(content.trim());

      if (parsed && typeof parsed === 'object') {
        // New format: { message: string, queries: string[] }
        if (parsed.message && typeof parsed.message === 'string') {
          friendlyMessage = parsed.message;
        }
        // Try 'queries' field first (new format), fall back to 'urls' (old format)
        if (Array.isArray(parsed.queries)) {
          queries = parsed.queries.filter((q: unknown) => typeof q === 'string').slice(0, 10);
        } else if (Array.isArray(parsed.urls)) {
          queries = parsed.urls.filter((u: unknown) => typeof u === 'string').slice(0, 10);
        } else if (Array.isArray(parsed)) {
          // Old format: just an array of queries
          queries = parsed.filter((q: unknown) => typeof q === 'string').slice(0, 10);
        }
        console.log('[Generate Query] Successfully parsed response with', queries.length, 'queries');
      } else {
        throw new Error('Response is not a valid JSON object');
      }
    } catch (parseError) {
      console.error('[Generate Query] Failed to parse JSON, trying fallback:', parseError);

      // Fallback: try to extract simple text queries from the response
      // Look for quoted phrases or common patterns
      const quotedRegex = /["'`]([^"'`]{5,100})['"` ]/g;
      let matches = content.match(quotedRegex);

      if (matches && matches.length > 0) {
        queries = matches.map(m => m.replace(/["'` ]/g, '')).slice(0, 10);
        console.log('[Generate Query] Extracted', queries.length, 'queries via regex');
      } else {
        // Last resort: return a default message
        friendlyMessage = 'I had trouble generating search queries. Please try rephrasing your request or being more specific about the papers you\'re interested in.';
      }
    }

    return NextResponse.json({
      message: friendlyMessage,
      queries: queries.length > 0 ? queries : null,
      hasQueries: queries.length > 0,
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
