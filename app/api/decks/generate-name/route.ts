import { NextRequest, NextResponse } from 'next/server';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

export const runtime = 'edge';

const model = new ChatOpenAI({
  modelName: 'x-ai/grok-4.1-fast',
  temperature: 0.7,
  maxTokens: 20,
  configuration: {
    baseURL: 'https://openrouter.ai/api/v1',
  },
  openAIApiKey: process.env.OPENROUTER_API_KEY,
});

export async function POST(request: NextRequest) {
  try {
    const { queries } = await request.json();

    if (!queries || !Array.isArray(queries) || queries.length === 0) {
      return NextResponse.json(
        { error: 'Queries array is required' },
        { status: 400 }
      );
    }

    // Use LLM to generate a concise, intelligent deck name
    const messages = [
      new SystemMessage(`You are a helpful assistant that generates concise, descriptive names for research paper collections.
Given search queries, create a short (2-5 words) name that captures the main topic or theme.
The name should be professional, clear, and capitalize key words.
DO NOT use quotation marks or special characters.
Examples:
- Queries: ["machine learning for healthcare", "deep learning medical diagnosis"] → Name: "ML in Healthcare"
- Queries: ["quantum computing algorithms", "quantum error correction"] → Name: "Quantum Computing"
- Queries: ["climate change modeling", "carbon capture technology"] → Name: "Climate Solutions"`),
      new HumanMessage(`Generate a concise name for a research deck with these queries: ${queries.join(', ')}`),
    ];

    const response = await model.invoke(messages);
    const generatedName = response.content.toString().trim() || 'Research Deck';

    return NextResponse.json({ name: generatedName });
  } catch (error) {
    console.error('Error generating deck name:', error);
    return NextResponse.json(
      { error: 'Failed to generate deck name' },
      { status: 500 }
    );
  }
}
