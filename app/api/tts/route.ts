import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const GEMINI_TTS_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

/**
 * Build a 44-byte WAV header for raw PCM data.
 * Format: 16-bit signed LE, 24 kHz, mono.
 */
function buildWavHeader(pcmLength: number): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  // "RIFF" chunk
  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + pcmLength, true); // file size - 8
  view.setUint32(8, 0x57415645, false); // "WAVE"

  // "fmt " sub-chunk
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true); // sub-chunk size (PCM = 16)
  view.setUint16(20, 1, true); // audio format (1 = PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // "data" sub-chunk
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, pcmLength, true);

  return new Uint8Array(header);
}

// POST /api/tts — Convert text to speech via Gemini TTS
export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'GEMINI_API_KEY not configured' }, { status: 500 });
  }

  try {
    const { text } = await request.json();

    if (!text || typeof text !== 'string') {
      return NextResponse.json({ error: 'text is required' }, { status: 400 });
    }

    // Guard against overly long text
    const truncated = text.slice(0, 4000);

    const response = await fetch(`${GEMINI_TTS_URL}?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: truncated }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      console.error('[TTS] Gemini error:', response.status, errorText);
      return NextResponse.json({ error: 'TTS generation failed' }, { status: 502 });
    }

    const data = await response.json();
    const base64Audio = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      console.error('[TTS] No audio data in response');
      return NextResponse.json({ error: 'No audio in response' }, { status: 502 });
    }

    // Decode base64 PCM to bytes
    const pcmBytes = Buffer.from(base64Audio, 'base64');

    // Build WAV: header + PCM data
    const wavHeader = buildWavHeader(pcmBytes.length);
    const wav = new Uint8Array(wavHeader.length + pcmBytes.length);
    wav.set(wavHeader, 0);
    wav.set(pcmBytes, wavHeader.length);

    return new Response(wav.buffer, {
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error: any) {
    console.error('[TTS] Error:', error);
    return NextResponse.json(
      { error: error.message || 'TTS failed' },
      { status: 500 }
    );
  }
}
