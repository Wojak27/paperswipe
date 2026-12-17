import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { synthesizeSpeech, TTSDisabledError } from '@/lib/ai/tts';
import { AIConfigError } from '@/lib/ai/config';

export const runtime = 'nodejs';

// POST /api/tts — Convert text to speech (provider set by TTS_PROVIDER)
export async function POST(request: NextRequest) {
  // Every call spends TTS credits, so the route is for signed-in users only.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { text } = await request.json();

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'text is required' }, { status: 400 });
    }

    // Guard against overly long text
    const truncated = text.slice(0, 4000);

    // Provider chosen by TTS_PROVIDER (gemini | openai-compatible | none), see lib/ai/tts.ts
    const { audio, contentType } = await synthesizeSpeech(truncated);

    return new Response(audio as unknown as BodyInit, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error: unknown) {
    if (error instanceof TTSDisabledError) {
      return NextResponse.json({ error: 'Text-to-speech is disabled on this server' }, { status: 501 });
    }
    if (error instanceof AIConfigError) {
      console.error('[TTS] Misconfigured:', error.message);
      return NextResponse.json({ error: 'Text-to-speech is not configured' }, { status: 500 });
    }
    console.error('[TTS] Error:', error);
    return NextResponse.json({ error: 'TTS generation failed' }, { status: 502 });
  }
}
