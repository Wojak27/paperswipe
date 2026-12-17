import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseFake } from '../../helpers/supabase-fake';

let userClient = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => userClient.client }));

import { POST } from '@/app/api/tts/route';

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/tts', { method: 'POST', body: JSON.stringify(body) }));

describe('POST /api/tts', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key');
    userClient = createSupabaseFake({}, { user: { id: 'u1' } });
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('rejects anonymous callers without calling the paid API', async () => {
    userClient = createSupabaseFake({}, { user: null });
    const res = await post({ text: 'hello' });
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires text', async () => {
    expect((await post({})).status).toBe(400);
    expect((await post({ text: 42 })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails clearly when the API key is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    expect((await post({ text: 'hello' })).status).toBe(500);
  });

  it('returns WAV audio for a signed-in user and caps the text length', async () => {
    const pcm = Buffer.from([1, 2, 3, 4]).toString('base64');
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: pcm, mimeType: 'audio/L16;rate=24000' } }] } }] })),
    );

    const res = await post({ text: 'x'.repeat(10_000) });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/wav');
    const body = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(body.slice(0, 4))).toBe('RIFF');
    expect(body.length).toBe(44 + 4);
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(JSON.stringify(sent).length).toBeLessThan(5000);
  });

  it('does not echo upstream error details to the client', async () => {
    fetchMock.mockResolvedValue(new Response('{"error":{"message":"API key not valid: AIza-secret"}}', { status: 400 }));
    const res = await post({ text: 'hello' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await res.text()).not.toContain('AIza-secret');
  });
});
