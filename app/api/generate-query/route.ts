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
  modelName: 'openrouter/sherlock-dash-alpha',
  temperature: 0.7,
  maxTokens: 300,
  configuration: {
    baseURL: 'https://openrouter.ai/api/v1',
  },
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

IMPORTANT: For this first message, immediately generate search queries. Do not ask clarifying questions.

Your task:
1. Generate 3-5 specific arXiv search queries based on the user's interests
2. Use technical terms and keywords that work well with arXiv's search
3. Each query should be 2-5 keywords
4. Vary the queries to cover different aspects or approaches

CRITICAL: You MUST format your response EXACTLY like this:
QUERIES:
deep learning computer vision
neural networks image classification
convolutional neural networks
transformer models vision
self-supervised learning

Start with a brief friendly message, then on a new line write "QUERIES:" followed by the queries, one per line.`;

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

    console.log('[Generate Query] AI Response:', content);

    // Check if response contains queries
    const hasQueries = content.includes('QUERIES:');
    let queries: string[] = [];

    if (hasQueries) {
      // Extract queries from response
      const queriesSection = content.split('QUERIES:')[1];
      queries = queriesSection
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0 && line.length < 100) // Filter out very long lines
        .map(line => line.replace(/^\d+[\.)]\s*/, '')) // Remove numbering
        .map(line => line.replace(/^[-*•]\s*/, '')) // Remove bullet points
        .filter(line => line.length > 2) // Must have some content
        .slice(0, 5);

      console.log('[Generate Query] Extracted queries:', queries);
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
