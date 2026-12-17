/**
 * Authentication for cron/job endpoints.
 *
 * Vercel Cron calls these routes with `Authorization: Bearer $CRON_SECRET`.
 * The check fails closed: a deployment without CRON_SECRET rejects every
 * request, rather than accepting "Bearer undefined" or skipping verification.
 */

/** Compare two strings in time that depends only on their lengths. */
function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  // Fold the length difference into the result instead of returning early.
  let diff = aBytes.length ^ bBytes.length;
  const length = Math.max(aBytes.length, bBytes.length);
  for (let i = 0; i < length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

/**
 * True only when CRON_SECRET is configured and the request carries it as a
 * bearer token. Works in both the Node and Edge runtimes.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[cron-auth] CRON_SECRET is not set; rejecting cron request');
    return false;
  }

  const header = request.headers.get('authorization');
  if (!header) return false;

  return timingSafeEqual(header, `Bearer ${secret}`);
}
