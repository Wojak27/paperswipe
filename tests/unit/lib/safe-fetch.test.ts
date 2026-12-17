import { describe, it, expect, vi, beforeEach } from 'vitest';

const lookup = vi.fn();
vi.mock('node:dns/promises', () => ({ lookup: (...args: unknown[]) => lookup(...args), default: {} }));

import {
  assertPublicHttpUrl,
  assertResolvesToPublicAddress,
  isPrivateAddress,
  isPublicHttpUrl,
  safeFetch,
  UnsafeUrlError,
} from '@/lib/safe-fetch';

beforeEach(() => {
  lookup.mockReset();
  lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
});

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1', '127.255.255.254', '10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1',
    '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '[::1]',
  ])('%s is private', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '93.184.216.34', '172.32.0.1', '172.15.255.255', '192.167.1.1', '100.128.0.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])(
    '%s is public',
    (ip) => {
      expect(isPrivateAddress(ip)).toBe(false);
    },
  );

  it('treats anything that is not an IP as unsafe', () => {
    expect(isPrivateAddress('example.com')).toBe(true);
    expect(isPrivateAddress('')).toBe(true);
  });
});

describe('assertPublicHttpUrl', () => {
  it('accepts ordinary http(s) URLs', () => {
    expect(assertPublicHttpUrl('https://arxiv.org/pdf/1706.03762').hostname).toBe('arxiv.org');
    expect(isPublicHttpUrl('http://example.org:8080/a.pdf')).toBe(true);
    expect(isPublicHttpUrl('https://8.8.8.8/x')).toBe(true);
  });

  it.each([
    ['not a url', /Invalid URL/],
    ['file:///etc/passwd', /protocol/],
    ['gopher://example.com/', /protocol/],
    ['ftp://example.com/a.pdf', /protocol/],
    ['javascript:alert(1)', /protocol/],
    ['data:text/html,hi', /protocol/],
    ['https://user:pass@example.com/', /credentials/],
    ['http://localhost:3000/', /not publicly routable/],
    ['http://api.localhost/', /not publicly routable/],
    ['http://printer.local/', /not publicly routable/],
    ['http://metadata.google.internal/computeMetadata/v1/', /not publicly routable/],
    ['http://intranet/', /not publicly routable/],
    ['http://127.0.0.1:6379/', /not publicly routable/],
    ['http://169.254.169.254/latest/meta-data/', /not publicly routable/],
    ['http://10.1.2.3/', /not publicly routable/],
    ['http://[::1]/', /not publicly routable/],
    ['http://[::ffff:127.0.0.1]/', /not publicly routable/],
    // Alternative spellings of 127.0.0.1 that the URL parser canonicalises.
    ['http://2130706433/', /not publicly routable/],
    ['http://0x7f.0.0.1/', /not publicly routable/],
    ['http://017700000001/', /not publicly routable/],
    ['http://127.1/', /not publicly routable/],
    ['http://localhost./', /not publicly routable/],
  ])('rejects %s', (url, message) => {
    expect(() => assertPublicHttpUrl(url)).toThrow(UnsafeUrlError);
    expect(() => assertPublicHttpUrl(url)).toThrow(message);
    expect(isPublicHttpUrl(url)).toBe(false);
  });
});

describe('assertResolvesToPublicAddress', () => {
  it('accepts a host that resolves to public addresses only', async () => {
    await expect(assertResolvesToPublicAddress('https://example.org/a.pdf')).resolves.toBeInstanceOf(URL);
    expect(lookup).toHaveBeenCalledWith('example.org', { all: true });
  });

  it('rejects a public-looking name that resolves to an internal address', async () => {
    lookup.mockResolvedValue([{ address: '93.184.216.34' }, { address: '10.0.0.5' }]);
    await expect(assertResolvesToPublicAddress('https://rebind.example.org/')).rejects.toThrow(/non-public address/);
  });

  it('rejects hosts that do not resolve', async () => {
    lookup.mockRejectedValue(new Error('ENOTFOUND'));
    await expect(assertResolvesToPublicAddress('https://nope.example.org/')).rejects.toThrow(/Could not resolve/);
    lookup.mockResolvedValue([]);
    await expect(assertResolvesToPublicAddress('https://nope.example.org/')).rejects.toThrow(UnsafeUrlError);
  });

  it('skips DNS for IP literals', async () => {
    await assertResolvesToPublicAddress('https://8.8.8.8/');
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('safeFetch', () => {
  const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } });

  it('fetches a public URL with redirects disabled at the fetch level', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('%PDF-1.7'));
    vi.stubGlobal('fetch', fetchMock);

    const res = await safeFetch('https://example.org/a.pdf', { headers: { Range: 'bytes=0-9' } });

    expect(await res.text()).toBe('%PDF-1.7');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://example.org/a.pdf');
    expect(init).toMatchObject({ redirect: 'manual', headers: { Range: 'bytes=0-9' } });
  });

  it('never contacts a private target', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(safeFetch('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(UnsafeUrlError);
    await expect(safeFetch('file:///etc/passwd')).rejects.toThrow(UnsafeUrlError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('follows redirects between public hosts, resolving relative locations', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(redirect('/final.pdf', 301))
      .mockResolvedValueOnce(redirect('https://cdn.example.net/x.pdf', 307))
      .mockResolvedValueOnce(new Response('ok'));
    vi.stubGlobal('fetch', fetchMock);

    const res = await safeFetch('https://example.org/start');

    expect(await res.text()).toBe('ok');
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://example.org/start',
      'https://example.org/final.pdf',
      'https://cdn.example.net/x.pdf',
    ]);
  });

  it('refuses a redirect that leads to an internal address', async () => {
    // The classic bypass: a public URL that 302s to loopback.
    const fetchMock = vi.fn().mockResolvedValueOnce(redirect('http://127.0.0.1:6379/'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(safeFetch('https://evil.example.org/redirect')).rejects.toThrow(UnsafeUrlError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect to a host that resolves internally', async () => {
    lookup.mockResolvedValueOnce([{ address: '93.184.216.34' }]).mockResolvedValueOnce([{ address: '192.168.0.10' }]);
    const fetchMock = vi.fn().mockResolvedValueOnce(redirect('https://internal.example.org/'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(safeFetch('https://example.org/')).rejects.toThrow(/non-public address/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives up after too many redirects', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => redirect('https://example.org/loop'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(safeFetch('https://example.org/loop', {}, { maxRedirects: 2 })).rejects.toThrow(/Too many redirects/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('returns a redirect response that has no Location header as-is', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 302 })));
    expect((await safeFetch('https://example.org/')).status).toBe(302);
  });
});
