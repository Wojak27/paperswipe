import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isAuthorizedCronRequest } from '@/lib/cron-auth';

const req = (authorization?: string) =>
  new Request('http://localhost/api/jobs/x', { headers: authorization ? { authorization } : {} });

describe('isAuthorizedCronRequest', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('accepts the configured bearer secret', () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect(isAuthorizedCronRequest(req('Bearer s3cret'))).toBe(true);
  });

  it('rejects a wrong, partial or missing token', () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect(isAuthorizedCronRequest(req('Bearer wrong!'))).toBe(false);
    expect(isAuthorizedCronRequest(req('Bearer s3cre'))).toBe(false);
    expect(isAuthorizedCronRequest(req('Bearer s3cretX'))).toBe(false);
    expect(isAuthorizedCronRequest(req('s3cret'))).toBe(false);
    expect(isAuthorizedCronRequest(req())).toBe(false);
  });

  it('fails closed when CRON_SECRET is not configured', () => {
    // Regression: the header was compared with `Bearer ${undefined}`, so sending
    // "Bearer undefined" authenticated on any deployment missing the variable.
    vi.stubEnv('CRON_SECRET', undefined as unknown as string);
    expect(isAuthorizedCronRequest(req('Bearer undefined'))).toBe(false);
    expect(isAuthorizedCronRequest(req())).toBe(false);

    vi.stubEnv('CRON_SECRET', '');
    expect(isAuthorizedCronRequest(req('Bearer '))).toBe(false);
  });
});
