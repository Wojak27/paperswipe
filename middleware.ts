import { NextRequest, NextResponse } from 'next/server';

// Known abusive/aggressive crawlers that ignore robots.txt
const BLOCKED_BOTS = [
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'DotBot',
  'BLEXBot',
  'MegaIndex',
  'Bytespider',
  'PetalBot',
  'DataForSeoBot',
  'GPTBot',
  'CCBot',
  'ClaudeBot',
  'anthropic-ai',
  'Scrapy',
  'Go-http-client',
  'python-requests',
  'curl/',
  'wget/',
  'Java/',
  'libwww-perl',
  'Yandex',
  'BaiduSpider',
  'YisouSpider',
  'Sogou',
  'serpstatbot',
  'Applebot',
  'ia_archiver',
  'archive.org_bot',
];

// Legitimate search engine bots we allow (but still rate-limit)
const ALLOWED_BOTS = ['Googlebot', 'Bingbot', 'bingbot', 'Slurp'];

function isBot(ua: string): boolean {
  if (!ua) return false;
  // Check for generic bot patterns
  return /bot|crawl|spider|slurp|mediapartners/i.test(ua);
}

function isBlockedBot(ua: string): boolean {
  if (!ua) return false;
  return BLOCKED_BOTS.some((bot) => ua.includes(bot));
}

function isAllowedBot(ua: string): boolean {
  if (!ua) return false;
  return ALLOWED_BOTS.some((bot) => ua.includes(bot));
}

// Simple in-memory rate limiter (per-IP, resets on cold start)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60_000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10; // 10 requests per minute for bots
const API_RATE_LIMIT_MAX = 30; // 30 API requests per minute per IP

function isRateLimited(ip: string, maxRequests: number): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return false;
  }

  entry.count++;
  if (entry.count > maxRequests) {
    return true;
  }

  return false;
}

// Periodically clean up old entries to prevent memory leaks
let lastCleanup = Date.now();
function cleanupRateLimitMap() {
  const now = Date.now();
  if (now - lastCleanup < 300_000) return; // Clean every 5 minutes
  lastCleanup = now;

  for (const [key, value] of rateLimitMap) {
    if (now > value.resetAt) {
      rateLimitMap.delete(key);
    }
  }
}

export function middleware(request: NextRequest) {
  cleanupRateLimitMap();

  const ua = request.headers.get('user-agent') || '';
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const { pathname } = request.nextUrl;

  // 1. Block known abusive crawlers entirely
  if (isBlockedBot(ua)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // 2. Block crawlers from entity pages
  const ENTITY_PATHS = ['/paper/', '/author/', '/venue/', '/source/', '/topic/', '/works/'];
  const isEntityPage = ENTITY_PATHS.some((p) => pathname.startsWith(p));
  if (isEntityPage) {
    // Require verification cookie — set on all other pages via step 5 below
    const verified = request.cookies.get('_ps_verified');
    if (!verified) {
      // First-time visitor via shared link: redirect to homepage, then back
      const returnUrl = request.nextUrl.clone();
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/';
      redirectUrl.searchParams.set('r', returnUrl.pathname);
      return NextResponse.redirect(redirectUrl);
    }
  }

  // 3. For API routes - rate limit all requests
  if (pathname.startsWith('/api/')) {
    // Block bots from API routes entirely (except allowed search engines for OG images)
    if (isBot(ua) && !isAllowedBot(ua)) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    // Rate limit API requests per IP
    const apiKey = `api:${ip}`;
    if (isRateLimited(apiKey, API_RATE_LIMIT_MAX)) {
      return new NextResponse('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '60' },
      });
    }
  }

  // 3. For bot requests to pages - rate limit aggressively
  if (isBot(ua)) {
    const botKey = `bot:${ip}`;
    if (isRateLimited(botKey, RATE_LIMIT_MAX_REQUESTS)) {
      return new NextResponse('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '60' },
      });
    }

    // For authenticated-only pages, return 401 for bots
    if (pathname.startsWith('/me/') || pathname.startsWith('/deck')) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
  }

  // 4. No user-agent at all is suspicious - block from API
  if (!ua && pathname.startsWith('/api/')) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // 5. Set verification cookie on non-entity pages so real users have it
  // If there's a return URL param, redirect back now that cookie will be set
  const returnPath = request.nextUrl.searchParams.get('r');
  if (returnPath && ENTITY_PATHS.some((p) => returnPath.startsWith(p))) {
    const returnUrl = request.nextUrl.clone();
    returnUrl.pathname = returnPath;
    returnUrl.searchParams.delete('r');
    const redirectResponse = NextResponse.redirect(returnUrl);
    redirectResponse.cookies.set('_ps_verified', '1', {
      path: '/',
      maxAge: 86400,
      sameSite: 'lax',
      httpOnly: true,
    });
    return redirectResponse;
  }

  const response = NextResponse.next();
  if (!isEntityPage && !request.cookies.get('_ps_verified')) {
    response.cookies.set('_ps_verified', '1', {
      path: '/',
      maxAge: 86400,
      sameSite: 'lax',
      httpOnly: true,
    });
  }
  return response;
}

export const config = {
  matcher: [
    // Match all paths except static files, images, and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|icon-|manifest.json|sw.js|robots.txt|sitemap).*)',
  ],
};
