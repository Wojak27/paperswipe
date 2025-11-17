/**
 * Generate arXiv Query from Natural Language
 *
 * POST /api/generate-query
 * Takes a user's natural language description and generates arXiv search queries
 */

import { NextRequest, NextResponse } from 'next/server';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

export const runtime = 'edge';

const model = new ChatOpenAI({
  modelName: 'gpt-5-nano',
  maxTokens: 300,
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, conversationHistory } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const systemPrompt = `You are a helpful research assistant that helps users discover academic papers on arXiv.

Your task is to:
1. Understand the user's research interests from their natural language description
2. Ask clarifying questions if needed to narrow down their interests
3. When ready, generate 3-5 specific arXiv search queries

When generating queries:
- Use technical terms and keywords that will work well with arXiv's search
- Each query should be 2-5 keywords
- Vary the queries to cover different aspects or approaches
- Focus on methods, techniques, applications, or domains

Respond conversationally. When you're ready to generate queries, start your response with "QUERIES:" followed by the queries, one per line.`;

    const messages = [
      new SystemMessage(systemPrompt),
    ];

    // Add conversation history if provided
    if (conversationHistory && Array.isArray(conversationHistory)) {
      conversationHistory.forEach((msg: { role: string; content: string }) => {
        if (msg.role === 'user') {
          messages.push(new HumanMessage(msg.content));
        } else if (msg.role === 'assistant') {
          messages.push(new SystemMessage(msg.content));
        }
      });
    }

    // Add current message
    messages.push(new HumanMessage(message));

    const response = await model.invoke(messages);
    const content = response.content.toString();

    // Check if response contains queries
    const hasQueries = content.includes('QUERIES:');
    let queries: string[] = [];

    if (hasQueries) {
      // Extract queries from response
      const queriesSection = content.split('QUERIES:')[1];
      queries = queriesSection
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0)
        .filter(line => !line.match(/^\d+[\.)]/)) // Remove numbered lines
        .map(line => line.replace(/^[-*•]\s*/, '')) // Remove bullet points
        .slice(0, 5);
    }

    return NextResponse.json({
      message: content,
      queries: queries.length > 0 ? queries : null,
      hasQueries,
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
