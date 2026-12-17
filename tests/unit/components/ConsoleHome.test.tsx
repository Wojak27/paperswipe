// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ConsolePage from '@/app/console/page';

let count: number | null;
let name: string | undefined;
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      data: [],
      gte: () => ({ count }),
    };
    return {
      auth: { getUser: async () => ({ data: { user: { id: 'test', user_metadata: { full_name: name } } } }) },
      from: () => query,
    };
  },
}));

afterEach(cleanup);

it.each([0, null, 1, 4])('offers a next step for a review count of %s', async value => {
  count = value;
  name = value ? 'Ada Lovelace' : undefined;
  render(await ConsolePage());
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(value ? 'Welcome back, Ada.' : 'Welcome back.');
  const primary = screen.getByRole('link', { name: value ? 'Open review' : 'Browse decks' });
  expect(primary.getAttribute('href')).toBe(value ? '/console/saved' : '/console/deck');
  if (value === 1) expect(screen.getByText(/One paper caught/)).toBeTruthy();
  if (value === 4) expect(screen.getByText(/4 papers/)).toBeTruthy();
  expect(screen.getAllByRole('link').map(a => a.getAttribute('href')).sort()).toEqual([
    '/console/deck', '/console/projects', '/console/saved', '/console/saved?tab=bookmarks', '/console/settings',
  ]);
});
