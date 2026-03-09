import { NextResponse } from 'next/server';
import { listAvailableModels } from '@/lib/blog/content-llm';

export async function GET() {
  try {
    const models = await listAvailableModels();
    return NextResponse.json({ models });
  } catch (error) {
    console.error('[Blog Models] Error listing models:', error);
    return NextResponse.json({ models: [] });
  }
}
