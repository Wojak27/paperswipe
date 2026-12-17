/**
 * Text-to-speech behind a provider switch (TTS_PROVIDER, see lib/ai/config.ts).
 *
 *   gemini: Gemini TTS (returns raw PCM, wrapped here as WAV)
 *   openai: any OpenAI-compatible POST /audio/speech: OpenAI, or local servers
 *           like Kokoro-FastAPI, LocalAI, openedai-speech
 *   none:   disabled
 *
 * Server-only.
 */

import { resolveTTSConfig, type TTSConfig } from './config';

export class TTSDisabledError extends Error {
  constructor() {
    super('Text-to-speech is disabled (TTS_PROVIDER=none)');
    this.name = 'TTSDisabledError';
  }
}

export interface SpeechResult {
  audio: Uint8Array;
  contentType: string;
}

/** 44-byte WAV header for 16-bit signed LE mono PCM. */
export function buildWavHeader(pcmLength: number, sampleRate = 24000): Uint8Array {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);

  view.setUint32(0, 0x52494646, false); // "RIFF"
  view.setUint32(4, 36 + pcmLength, true);
  view.setUint32(8, 0x57415645, false); // "WAVE"
  view.setUint32(12, 0x666d7420, false); // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  view.setUint32(36, 0x64617461, false); // "data"
  view.setUint32(40, pcmLength, true);
  return new Uint8Array(header);
}

async function geminiSpeech(cfg: TTSConfig, text: string): Promise<SpeechResult> {
  const res = await fetch(`${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`, {
    method: 'POST',
    // Key in a header, not the URL, so it never lands in access logs.
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice } } },
      },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    throw new Error(`Gemini TTS error ${res.status}: ${(await res.text().catch(() => '')).slice(0, 500)}`);
  }
  const data = await res.json();
  const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!b64) throw new Error('Gemini TTS returned no audio');

  const pcm = Buffer.from(b64, 'base64');
  const header = buildWavHeader(pcm.length);
  const wav = new Uint8Array(header.length + pcm.length);
  wav.set(header, 0);
  wav.set(pcm, header.length);
  return { audio: wav, contentType: 'audio/wav' };
}

async function openaiSpeech(cfg: TTSConfig, text: string): Promise<SpeechResult> {
  const res = await fetch(`${cfg.baseUrl}/audio/speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({ model: cfg.model, input: text, voice: cfg.voice, response_format: 'wav' }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) {
    throw new Error(`TTS error ${res.status} from ${cfg.baseUrl}: ${(await res.text().catch(() => '')).slice(0, 500)}`);
  }
  return {
    audio: new Uint8Array(await res.arrayBuffer()),
    contentType: res.headers.get('content-type') || 'audio/wav',
  };
}

export async function synthesizeSpeech(text: string): Promise<SpeechResult> {
  const cfg = resolveTTSConfig();
  switch (cfg.provider) {
    case 'none':
      throw new TTSDisabledError();
    case 'gemini':
      return geminiSpeech(cfg, text);
    case 'openai':
      return openaiSpeech(cfg, text);
  }
}
