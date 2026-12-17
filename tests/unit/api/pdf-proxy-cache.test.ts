import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createSupabaseFake } from '../../helpers/supabase-fake';

const lookup = vi.fn();
vi.mock('node:dns/promises', () => ({ lookup: (...a: unknown[]) => lookup(...a), default: {} }));

let fake = createSupabaseFake();
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: async () => fake.client,
  getAdminClient: () => fake.client,
}));

type Route = typeof import('@/app/api/pdf-proxy/route');
let route: Route;
let fetchMock: ReturnType<typeof vi.fn>;

const PDF = new TextEncoder().encode('%PDF-1.7 0123456789 abcdefghij').buffer;
const pdfResponse = () => new Response(PDF.slice(0), { status: 200, headers: { 'content-type': 'application/pdf' } });
const get = (pdfUrl: string, headers: Record<string, string> = {}, paperId = 'W1') =>
  route.GET(new NextRequest(`http://localhost/api/pdf-proxy?paperId=${paperId}&pdfUrl=${encodeURIComponent(pdfUrl)}`, { headers }));
const head = (pdfUrl: string) =>
  route.HEAD(new NextRequest(`http://localhost/api/pdf-proxy?paperId=W1&pdfUrl=${encodeURIComponent(pdfUrl)}`, { method: 'HEAD' }));
const upstreamCalls = () => fetchMock.mock.calls.map((c) => String(c[0]));

const ARXIV = 'https://arxiv.org/pdf/1706.03762';

beforeEach(async () => {
  // The cache, limiter and back-off table are module state: start clean each test.
  vi.resetModules();
  fake = createSupabaseFake();
  lookup.mockReset();
  lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
  fetchMock = vi.fn(async () => pdfResponse());
  vi.stubGlobal('fetch', fetchMock);
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  route = await import('@/app/api/pdf-proxy/route');
});

describe('/api/pdf-proxy server-side cache', () => {
  it('downloads a PDF from the publisher once and serves repeats from memory', async () => {
    // Regression: the same PDF was fetched from arXiv again for every request.
    const first = await get(ARXIV);
    const second = await get(ARXIV);
    const third = await get(ARXIV, {}, 'W-other-paper-id');

    expect(first.status).toBe(200);
    expect(first.headers.get('x-pdf-cache')).toBe('MISS');
    expect(second.headers.get('x-pdf-cache')).toBe('HIT');
    expect(third.headers.get('x-pdf-cache')).toBe('HIT');
    expect(await second.text()).toBe('%PDF-1.7 0123456789 abcdefghij');
    expect(upstreamCalls()).toEqual([ARXIV]);
  });

  it('collapses concurrent requests for one PDF into a single download', async () => {
    const responses = await Promise.all([get(ARXIV), get(ARXIV), get(ARXIV), get(ARXIV)]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(upstreamCalls()).toHaveLength(1);
  });

  it('answers byte-range requests from the cached copy without contacting the publisher', async () => {
    // pdf.js asks for dozens of ranges per document; forwarding each one
    // upstream is what triggered publisher rate limits.
    await get(ARXIV);
    fetchMock.mockClear();

    const res = await get(ARXIV, { range: 'bytes=9-18' });

    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe(`bytes 9-18/${PDF.byteLength}`);
    expect(res.headers.get('content-length')).toBe('10');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(await res.text()).toBe('0123456789');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 416 for a range past the end of a cached file', async () => {
    await get(ARXIV);
    const res = await get(ARXIV, { range: 'bytes=99999-' });
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe(`bytes */${PDF.byteLength}`);
  });

  it('answers HEAD from the cached copy', async () => {
    await get(ARXIV);
    fetchMock.mockClear();

    const res = await head(ARXIV);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe(String(PDF.byteLength));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets browsers and CDNs keep successful responses', async () => {
    const res = await get(ARXIV);
    const cacheControl = res.headers.get('cache-control') ?? '';
    expect(cacheControl).toContain('public');
    expect(cacheControl).toMatch(/max-age=\d{4,}/);
    expect(cacheControl).toMatch(/s-maxage=\d{4,}/);
  });

  it('does not cache or mark as cacheable a failed download', async () => {
    fetchMock.mockRejectedValueOnce(new Error('socket hang up'));
    const failed = await get(ARXIV);
    expect(failed.status).toBeGreaterThanOrEqual(500);
    expect(failed.headers.get('cache-control') ?? '').not.toContain('max-age=86400');
  });
});

describe('/api/pdf-proxy does not make one download wait for another host', () => {
  it('serves a quick PDF while a slow download from a different publisher is still running', async () => {
    // Regression: one global queue ran every download in turn with a 2-4 s pause.
    let finishSlow!: (r: Response) => void;
    fetchMock.mockImplementation((url: unknown) =>
      String(url).includes('ieeexplore')
        ? new Promise<Response>((resolve) => (finishSlow = resolve))
        : Promise.resolve(pdfResponse()),
    );

    const slow = get('https://ieeexplore.ieee.org/ielx7/big.pdf', {}, 'W-slow');
    const fast = await get(ARXIV, {}, 'W-fast');

    expect(fast.status).toBe(200);
    finishSlow(pdfResponse());
    expect((await slow).status).toBe(200);
  });
});

describe('/api/pdf-proxy back-off', () => {
  it('passes a publisher 429 on with Retry-After, and holds off that URL only', async () => {
    fetchMock.mockResolvedValueOnce(new Response('slow down', { status: 429, headers: { 'retry-after': '7' } }));

    const limited = await get(ARXIV);
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThanOrEqual(7);

    // Asking again straight away is answered locally, with the wait left.
    const again = await get(ARXIV);
    expect(again.status).toBe(429);
    expect(Number(again.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(upstreamCalls()).toHaveLength(1);

    // A different PDF is unaffected, even under the same paper id.
    const other = await get('https://arxiv.org/pdf/2309.15217');
    expect(other.status).toBe(200);
  });

  it('does not lock a paper out after a transient network error', async () => {
    // Regression: any failure made the proxy answer 429 for that paper for 60 s.
    fetchMock.mockRejectedValueOnce(new Error('ECONNRESET'));

    const failed = await get(ARXIV);
    expect(failed.status).toBe(502);

    const retried = await get(ARXIV);
    expect(retried.status).toBe(200);
    expect(upstreamCalls()).toHaveLength(2);
  });
});
