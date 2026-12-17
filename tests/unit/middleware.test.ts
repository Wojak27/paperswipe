import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

type Mw = typeof import('@/middleware');
let middleware: Mw['middleware'];

const request = (path: string, opts: { ua?: string | null; ip?: string; cookie?: string } = {}) => {
  const headers: Record<string, string> = {};
  const ua = opts.ua === undefined ? CHROME : opts.ua;
  if (ua) headers['user-agent'] = ua;
  if (opts.ip) headers['x-forwarded-for'] = opts.ip;
  if (opts.cookie) headers.cookie = opts.cookie;
  return new NextRequest(`http://localhost${path}`, { headers });
};
const status = (path: string, opts?: Parameters<typeof request>[1]) => middleware(request(path, opts)).status;
/** NextResponse.next() is a 200 carrying the x-middleware-next marker. */
const passes = (path: string, opts?: Parameters<typeof request>[1]) =>
  middleware(request(path, opts)).headers.get('x-middleware-next') === '1';

beforeEach(async () => {
  // The rate limiter keeps per-IP counters in module state.
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  ({ middleware } = await import('@/middleware'));
});

describe('crawler blocking', () => {
  it.each(['AhrefsBot/7.0', 'GPTBot/1.0', 'ClaudeBot/1.0', 'python-requests/2.31', 'curl/8.4.0', 'Scrapy/2.11'])(
    'blocks %s everywhere',
    (ua) => {
      expect(status('/', { ua })).toBe(403);
      expect(status('/api/search', { ua })).toBe(403);
    },
  );

  it('lets ordinary browsers through', () => {
    expect(passes('/')).toBe(true);
    expect(passes('/console/deck')).toBe(true);
    expect(passes('/api/search?q=x')).toBe(true);
  });

  it('lets allowed search engines read pages and API routes (OG images)', () => {
    expect(passes('/', { ua: GOOGLEBOT })).toBe(true);
    expect(passes('/api/og/paper?id=1', { ua: GOOGLEBOT })).toBe(true);
  });

  it('keeps unknown bots out of the API and the console', () => {
    const ua = 'SomeNewCrawler-bot/1.0';
    expect(status('/api/search', { ua })).toBe(403);
    expect(status('/console/saved', { ua })).toBe(401);
    expect(passes('/pricing', { ua })).toBe(true);
  });

  it('rejects API calls with no user agent at all, but not page views', () => {
    expect(status('/api/search', { ua: null })).toBe(403);
    expect(passes('/', { ua: null })).toBe(true);
  });
});

describe('entity pages', () => {
  it.each(['/paper/W1', '/author/A1', '/venue/V1', '/source/S1', '/topic/T1', '/works/W1'])(
    '%s needs the verification cookie',
    (path) => {
      expect(status(path)).toBe(404);
      expect(passes(path, { cookie: '_ps_verified=1' })).toBe(true);
    },
  );

  it('does not gate look-alike paths', () => {
    expect(passes('/papers')).toBe(true);
    expect(passes('/pricing')).toBe(true);
  });
});

describe('API rate limiting', () => {
  it('allows 30 requests a minute per IP, then answers 429 with Retry-After', () => {
    for (let i = 0; i < 30; i++) expect(passes('/api/quota', { ip: '1.1.1.1' })).toBe(true);
    const res = middleware(request('/api/quota', { ip: '1.1.1.1' }));
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
  });

  it('counts each IP separately, using the first x-forwarded-for hop', () => {
    for (let i = 0; i < 31; i++) middleware(request('/api/quota', { ip: '1.1.1.1, 10.0.0.1' }));
    expect(status('/api/quota', { ip: '1.1.1.1' })).toBe(429);
    expect(passes('/api/quota', { ip: '2.2.2.2' })).toBe(true);
  });

  it('opens a fresh window after a minute', () => {
    for (let i = 0; i < 31; i++) middleware(request('/api/quota', { ip: '1.1.1.1' }));
    expect(status('/api/quota', { ip: '1.1.1.1' })).toBe(429);
    vi.advanceTimersByTime(60_001);
    expect(passes('/api/quota', { ip: '1.1.1.1' })).toBe(true);
  });

  describe('PDF bytes have their own budget', () => {
    const PDF = '/api/pdf-proxy?paperId=W1&pdfUrl=https%3A%2F%2Farxiv.org%2Fpdf%2F1';

    it('reading a PDF does not use up the API budget', () => {
      // Regression: pdf.js loads one document with dozens of byte-range
      // requests. Counted against the 30/min API limit, opening a single PDF
      // could get the PDF itself, and then every other API call, answered 429.
      for (let i = 0; i < 100; i++) expect(passes(PDF, { ip: '1.1.1.1' })).toBe(true);
      for (let i = 0; i < 30; i++) expect(passes('/api/quota', { ip: '1.1.1.1' })).toBe(true);
      expect(status('/api/quota', { ip: '1.1.1.1' })).toBe(429);
    });

    it('API calls do not use up the PDF budget', () => {
      for (let i = 0; i < 31; i++) middleware(request('/api/quota', { ip: '1.1.1.1' }));
      expect(status('/api/quota', { ip: '1.1.1.1' })).toBe(429);
      expect(passes(PDF, { ip: '1.1.1.1' })).toBe(true);
    });

    it('is still limited, at 300 requests a minute per IP', () => {
      for (let i = 0; i < 300; i++) expect(passes(PDF, { ip: '1.1.1.1' })).toBe(true);
      const res = middleware(request(PDF, { ip: '1.1.1.1' }));
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('60');
      expect(passes(PDF, { ip: '2.2.2.2' })).toBe(true);
    });

    it('still refuses bots', () => {
      expect(status(PDF, { ua: 'SomeNewCrawler-bot/1.0' })).toBe(403);
    });
  });

  it('does not rate limit page views for browsers', () => {
    for (let i = 0; i < 100; i++) expect(passes('/pricing', { ip: '1.1.1.1' })).toBe(true);
  });

  it('limits allowed bots to 10 page requests a minute', () => {
    for (let i = 0; i < 10; i++) expect(passes('/blog', { ua: GOOGLEBOT, ip: '66.249.66.1' })).toBe(true);
    expect(status('/blog', { ua: GOOGLEBOT, ip: '66.249.66.1' })).toBe(429);
  });

  it('forgets expired counters during periodic cleanup', () => {
    for (let i = 0; i < 31; i++) middleware(request('/api/quota', { ip: '1.1.1.1' }));
    vi.advanceTimersByTime(300_001);
    expect(passes('/api/quota', { ip: '3.3.3.3' })).toBe(true);
    expect(passes('/api/quota', { ip: '1.1.1.1' })).toBe(true);
  });
});

describe('matcher', () => {
  it('skips static assets and Next internals', async () => {
    const { config } = await import('@/middleware');
    const re = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ['/_next/static/chunk.js', '/_next/image', '/favicon.ico', '/sw.js', '/robots.txt', '/manifest.json']) {
      expect(re.test(path)).toBe(false);
    }
    for (const path of ['/', '/console/deck', '/api/search']) {
      expect(re.test(path)).toBe(true);
    }
  });
});
