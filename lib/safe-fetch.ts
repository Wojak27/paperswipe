/**
 * Fetching caller-supplied URLs without becoming an SSRF proxy.
 *
 * A route that fetches a URL taken from the request can otherwise be pointed at
 * loopback, the cloud metadata service or any host on the private network, and
 * will hand the response back to the caller. `safeFetch` refuses such targets,
 * including when a public URL redirects to one.
 *
 * Node runtime only (uses node:dns).
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.intranet', '.corp'];

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

const inRange = (ip: number, base: string, bits: number) => {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ip & mask) === (ipv4ToInt(base) & mask);
};

// Everything that is not a globally routable unicast address.
const PRIVATE_V4: Array<[string, number]> = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, incl. cloud metadata (169.254.169.254)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved + broadcast
];

/** True for loopback, private, link-local and otherwise non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '').toLowerCase();
  const family = isIP(ip);

  if (family === 4) {
    const n = ipv4ToInt(ip);
    return PRIVATE_V4.some(([base, bits]) => inRange(n, base, bits));
  }

  if (family === 6) {
    // IPv4-mapped (::ffff:a.b.c.d or ::ffff:hhhh:hhhh) and NAT64: judge the IPv4 part.
    const dotted = /^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (dotted) return isPrivateAddress(dotted[1]);
    const hex = /^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
    if (hex) {
      const hi = parseInt(hex[1], 16);
      const lo = parseInt(hex[2], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (ip === '::' || ip === '::1') return true; // unspecified, loopback
    const first = parseInt(ip.split(':')[0] || '0', 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (ip.startsWith('2001:db8:')) return true; // documentation
    return false;
  }

  // Not an IP literal at all.
  return true;
}

/**
 * Parse `rawUrl` and check everything that can be checked without the network:
 * http(s) only, no embedded credentials, no internal hostname, no private IP
 * literal. Throws UnsafeUrlError; returns the parsed URL.
 *
 * (The WHATWG URL parser already canonicalises exotic IPv4 spellings such as
 * "2130706433", "0x7f.1" and "017700000001" to dotted form, so they are caught
 * by the literal check.)
 */
export function assertPublicHttpUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeUrlError('Invalid URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(`Unsupported protocol: ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError('URLs with embedded credentials are not allowed');
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname) throw new UnsafeUrlError('Missing hostname');

  const literal = hostname.replace(/^\[|\]$/g, '');
  if (isIP(literal)) {
    if (isPrivateAddress(literal)) throw new UnsafeUrlError('Address is not publicly routable');
    return url;
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix)) ||
    !hostname.includes('.') // single-label names only resolve on an internal network
  ) {
    throw new UnsafeUrlError('Hostname is not publicly routable');
  }

  return url;
}

/** Non-throwing form of assertPublicHttpUrl. */
export function isPublicHttpUrl(rawUrl: string): boolean {
  try {
    assertPublicHttpUrl(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Static checks plus DNS: every address the hostname resolves to must be public.
 * This stops a public-looking name that points at an internal address.
 */
export async function assertResolvesToPublicAddress(rawUrl: string): Promise<URL> {
  const url = assertPublicHttpUrl(rawUrl);
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(hostname)) return url;

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    throw new UnsafeUrlError(`Could not resolve host: ${hostname}`);
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new UnsafeUrlError('Hostname resolves to a non-public address');
  }
  return url;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * `fetch` for untrusted URLs. Validates the target, then follows redirects by
 * hand so that every hop is validated too (a plain `redirect: 'follow'` would
 * happily follow a public URL to http://127.0.0.1/). Rejects with
 * UnsafeUrlError when a target is refused.
 */
export async function safeFetch(
  rawUrl: string,
  init: Omit<RequestInit, 'redirect'> = {},
  options: { maxRedirects?: number } = {},
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? 5;
  let current = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertResolvesToPublicAddress(current);
    const response = await fetch(url, { ...init, redirect: 'manual' });

    if (!REDIRECT_STATUSES.has(response.status)) return response;

    const location = response.headers.get('location');
    if (!location) return response;
    // Free the socket before following.
    await response.body?.cancel().catch(() => {});
    current = new URL(location, url).toString();
  }

  throw new UnsafeUrlError('Too many redirects');
}
