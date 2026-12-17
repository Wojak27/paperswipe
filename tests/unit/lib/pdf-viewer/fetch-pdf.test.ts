import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchPdfBlob, createPdfFetcher } from '@/lib/pdf-viewer/fetch-pdf';

const pdf = (status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 200 ? '%PDF-1.7' : JSON.stringify({ error: 'x' }), {
    status,
    headers: { 'content-type': status === 200 ? 'application/pdf' : 'application/json', ...headers },
  });

let fetchImpl: ReturnType<typeof vi.fn>;
let sleep: ReturnType<typeof vi.fn>;
const run = (opts = {}) => fetchPdfBlob('/api/pdf-proxy?x=1', { fetchImpl: fetchImpl as any, sleep: sleep as any, ...opts });

beforeEach(() => {
  fetchImpl = vi.fn();
  sleep = vi.fn(async () => {});
});

describe('fetchPdfBlob', () => {
  it('returns the PDF as a blob', async () => {
    fetchImpl.mockResolvedValue(pdf());
    const result = await run();
    expect(result.kind).toBe('ok');
    expect(result.kind === 'ok' && (await result.blob.text())).toBe('%PDF-1.7');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403])('treats %d as "no PDF from this source"', async (status) => {
    fetchImpl.mockResolvedValue(pdf(status));
    expect(await run()).toEqual({ kind: 'unavailable', status });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('waits out a 429 for as long as the server asks, then retries', async () => {
    // Regression: a 429 was handed to pdf.js, which showed
    // "Unexpected server response (429) while retrieving PDF".
    fetchImpl.mockResolvedValueOnce(pdf(429, { 'retry-after': '4' })).mockResolvedValueOnce(pdf());
    const result = await run();
    expect(result.kind).toBe('ok');
    expect(sleep).toHaveBeenCalledWith(4000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('uses a short default wait when 429 has no Retry-After', async () => {
    fetchImpl.mockResolvedValueOnce(pdf(429)).mockResolvedValueOnce(pdf());
    await run();
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it('gives up on rate limiting after the retry budget, reporting the wait', async () => {
    fetchImpl.mockImplementation(async () => pdf(429, { 'retry-after': '5' }));
    expect(await run({ maxRateLimitRetries: 2 })).toEqual({ kind: 'rate-limited', retryAfterSeconds: 5 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('does not sit through a long Retry-After', async () => {
    fetchImpl.mockResolvedValue(pdf(429, { 'retry-after': '90' }));
    expect(await run()).toEqual({ kind: 'rate-limited', retryAfterSeconds: 90 });
    expect(sleep).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('reports other failures so the caller can fall back', async () => {
    fetchImpl.mockResolvedValueOnce(pdf(502));
    expect(await run()).toEqual({ kind: 'failed', status: 502 });
    fetchImpl.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await run()).toEqual({ kind: 'failed' });
  });

  it('rejects an empty or non-PDF body', async () => {
    fetchImpl.mockResolvedValueOnce(new Response('', { status: 200, headers: { 'content-type': 'application/pdf' } }));
    expect(await run()).toEqual({ kind: 'failed', status: 200 });
    fetchImpl.mockResolvedValueOnce(new Response('<html>blocked</html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    expect(await run()).toEqual({ kind: 'failed', status: 200 });
  });

  it('propagates aborts', async () => {
    const controller = new AbortController();
    fetchImpl.mockImplementation(async () => {
      controller.abort();
      throw new DOMException('Aborted', 'AbortError');
    });
    await expect(run({ signal: controller.signal })).rejects.toThrow('Aborted');
  });
});

describe('createPdfFetcher', () => {
  it('shares one request per URL, so a speculative fetch is reused', async () => {
    fetchImpl.mockImplementation(async () => pdf());
    const fetcher = createPdfFetcher({ fetchImpl: fetchImpl as any, sleep: sleep as any });

    const early = fetcher.fetch('/api/pdf-proxy?a');
    const later = fetcher.fetch('/api/pdf-proxy?a');
    const other = fetcher.fetch('/api/pdf-proxy?b');

    expect(later).toBe(early);
    expect((await early).kind).toBe('ok');
    await other;
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('forgets failures so a retry really retries', async () => {
    fetchImpl.mockResolvedValueOnce(pdf(502)).mockResolvedValueOnce(pdf());
    const fetcher = createPdfFetcher({ fetchImpl: fetchImpl as any, sleep: sleep as any });
    expect((await fetcher.fetch('/u')).kind).toBe('failed');
    expect((await fetcher.fetch('/u')).kind).toBe('ok');
  });

  it('forget() drops a cached result', async () => {
    fetchImpl.mockImplementation(async () => pdf());
    const fetcher = createPdfFetcher({ fetchImpl: fetchImpl as any, sleep: sleep as any });
    await fetcher.fetch('/u');
    fetcher.forget('/u');
    await fetcher.fetch('/u');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
