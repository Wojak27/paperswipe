import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// The handlers must reject before touching any backend, so every dependency is a
// tripwire: if an unauthorised request reaches one, the test fails loudly.
const tripwire = (name: string) => () => {
  throw new Error(`unauthorised request reached ${name}`);
};
vi.mock('@supabase/supabase-js', () => ({ createClient: tripwire('supabase-js') }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: tripwire('supabase server client'),
  getAdminClient: tripwire('supabase admin client'),
  createServiceClient: tripwire('supabase service client'),
}));
vi.mock('@/lib/email-campaigns/campaign-sender', () => ({ CampaignSender: tripwire('CampaignSender') }));
vi.mock('@/lib/blog/article-agent', () => ({}));
vi.mock('@/lib/blog/keyword-research', () => ({}));
vi.mock('@/lib/cron-logger', () => ({ withCronLogging: tripwire('cron logger'), logCronRun: tripwire('cron logger') }));

const routes = [
  ['cron/campaigns GET', () => import('@/app/api/cron/campaigns/route'), 'GET'],
  ['cron/campaigns POST', () => import('@/app/api/cron/campaigns/route'), 'POST'],
  ['jobs/update-stats', () => import('@/app/api/jobs/update-stats/route'), 'GET'],
  ['jobs/cleanup-works', () => import('@/app/api/jobs/cleanup-works/route'), 'GET'],
  ['jobs/blog-generate', () => import('@/app/api/jobs/blog-generate/route'), 'GET'],
  ['jobs/blog-keywords', () => import('@/app/api/jobs/blog-keywords/route'), 'GET'],
] as const;

const call = async (load: () => Promise<any>, method: string, authorization?: string) => {
  const mod = await load();
  const request = new NextRequest('http://localhost/api/x', {
    method,
    headers: authorization ? { authorization } : {},
    body: method === 'POST' ? JSON.stringify({}) : undefined,
  });
  return mod[method](request) as Promise<Response>;
};

describe.each(routes)('%s', (_name, load, method) => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('rejects requests without the secret', async () => {
    vi.stubEnv('CRON_SECRET', 's3cret');
    expect((await call(load, method)).status).toBe(401);
    expect((await call(load, method, 'Bearer nope')).status).toBe(401);
  });

  it('rejects everything when CRON_SECRET is not configured', async () => {
    vi.stubEnv('CRON_SECRET', undefined as unknown as string);
    expect((await call(load, method)).status).toBe(401);
    expect((await call(load, method, 'Bearer undefined')).status).toBe(401);
  });
});
