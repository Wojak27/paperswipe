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

import { GET, HEAD } from '@/app/api/pdf-proxy/route';

const request = (method: 'GET' | 'HEAD', pdfUrl: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost/api/pdf-proxy?paperId=W${Math.random().toString().slice(2, 10)}&pdfUrl=${encodeURIComponent(pdfUrl)}`, {
    method,
    headers,
  });

const INTERNAL_TARGETS = [
  'http://127.0.0.1:6379/',
  'http://localhost:54321/rest/v1/profiles',
  'http://169.254.169.254/latest/meta-data/iam/security-credentials/',
  'http://10.0.0.8/internal.pdf',
  'http://[::1]:3000/',
  'file:///etc/passwd',
  'http://2130706433/',
];

describe('/api/pdf-proxy refuses to be used as an SSRF proxy', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fake = createSupabaseFake();
    lookup.mockReset();
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  });

  it.each(INTERNAL_TARGETS)('GET with a Range header never fetches %s', async (target) => {
    const res = await GET(request('GET', target, { range: 'bytes=0-1023' }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(INTERNAL_TARGETS)('plain GET never fetches %s', async (target) => {
    const res = await GET(request('GET', target));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(INTERNAL_TARGETS)('HEAD never fetches %s', async (target) => {
    const res = await HEAD(request('HEAD', target));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not record a blocked domain for a refused URL', async () => {
    await GET(request('GET', 'http://127.0.0.1/', { range: 'bytes=0-1' }));
    expect(fake.opsFor('blocked_pdf_domains')).toHaveLength(0);
  });

  it('does not follow a public URL that redirects to an internal address', async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } }),
    );
    const res = await GET(request('GET', 'https://evil.example.org/paper.pdf', { range: 'bytes=0-1023' }));
    expect(res.status).toBeGreaterThanOrEqual(400);
    // Let the background cache fill for this URL settle too: it must be refused as well.
    await new Promise((r) => setTimeout(r, 20));
    const contacted = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(contacted.length).toBeGreaterThan(0);
    expect(contacted.every((url) => url === 'https://evil.example.org/paper.pdf')).toBe(true);
    expect(fetchMock.mock.calls.every((c) => c[1]?.redirect === 'manual')).toBe(true);
  });

  it('does not fetch a public-looking host that resolves to a private address', async () => {
    lookup.mockResolvedValue([{ address: '192.168.1.20', family: 4 }]);
    const res = await HEAD(request('HEAD', 'https://rebind.example.org/paper.pdf'));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still proxies a range request for a public PDF', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('%PDF-1.7 ...', {
        status: 206,
        headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-11/5000', 'content-length': '12' },
      }),
    );
    const res = await GET(request('GET', 'https://arxiv.org/pdf/1706.03762', { range: 'bytes=0-11' }));
    expect(res.status).toBe(206);
    expect(await res.text()).toBe('%PDF-1.7 ...');
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://arxiv.org/pdf/1706.03762');
  });

  it('requires a paperId', async () => {
    const res = await GET(new NextRequest('http://localhost/api/pdf-proxy?pdfUrl=https://arxiv.org/pdf/1'));
    expect(res.status).toBe(400);
  });
});
