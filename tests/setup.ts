import { afterEach, vi } from 'vitest';

// Tests must never reach a real backend. Give every suite inert defaults;
// individual tests override with vi.stubEnv().
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://supabase.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'anon-test-key';
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'service-role-test-key';
process.env.NEXT_PUBLIC_APP_URL ??= 'http://localhost:3000';

afterEach(() => {
  vi.useRealTimers();
});
