// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { useAuthStore } from '@/lib/store';

let pathname = '/console/deck';

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signOut: vi.fn() } }),
}));
vi.mock('@/components/shared-ui/ThemeToggle', () => ({ default: () => <button>theme</button> }));
// The real SearchBar pulls in toasts, dialogs and network calls; the sidebar only
// needs to mount it in the right place and react to its onClose.
vi.mock('@/components/search/SearchBar', () => ({
  default: ({ placement, onClose }: { placement?: string; onClose?: () => void }) => (
    <div data-testid="search-bar" data-placement={placement}>
      <input placeholder="Search papers..." />
      <button onClick={onClose}>close-search</button>
    </div>
  ),
}));

import ConsoleSidebar from '@/components/console/sidebar/ConsoleSidebar';

describe('ConsoleSidebar', () => {
  beforeEach(() => {
    pathname = '/console/deck';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ json: async () => ({ count: 3 }) }),
    );
    act(() => useAuthStore.getState().setUser({ id: 'u1', email: 'ada@example.com' }));
  });

  afterEach(() => {
    cleanup();
    act(() => useAuthStore.getState().setUser(null));
  });

  it('renders nothing for signed-out visitors', () => {
    act(() => useAuthStore.getState().setUser(null));
    const { container } = render(<ConsoleSidebar />);
    expect(container.firstChild).toBeNull();
  });

  it('shows the review badge with the hot-paper count', async () => {
    render(<ConsoleSidebar />);
    expect(await screen.findByText('3')).toBeTruthy();
  });

  describe('search in decks mode', () => {
    it('puts a search button at the top of the menu, above the nav items', () => {
      render(<ConsoleSidebar />);
      const search = screen.getByRole('button', { name: /search papers/i });
      const decks = screen.getByRole('link', { name: /decks/i });
      // DOCUMENT_POSITION_FOLLOWING: the Decks link comes after the search button.
      expect(search.compareDocumentPosition(decks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('opens the search bar as a centred dialog, Spotlight-style', async () => {
      const { container } = render(<ConsoleSidebar />);
      expect(screen.queryByTestId('search-bar')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /search papers/i }));

      const dialog = screen.getByRole('dialog', { name: /search papers/i });
      // The bar itself is code-split and arrives a tick later.
      const bar = await screen.findByTestId('search-bar');
      expect(dialog.contains(bar)).toBe(true);
      expect(bar.getAttribute('data-placement')).toBe('spotlight');
      // Portaled to <body> and centred there, not attached to the rail.
      expect(container.contains(dialog)).toBe(false);
      expect(dialog.closest('.fixed.inset-0')?.className).toContain('items-center justify-center');
    });

    it('closes when the search bar asks to close (X or Escape)', async () => {
      render(<ConsoleSidebar />);
      fireEvent.click(screen.getByRole('button', { name: /search papers/i }));
      fireEvent.click(await screen.findByText('close-search'));
      expect(screen.queryByTestId('search-bar')).toBeNull();
    });

    it('closes when the backdrop is clicked', () => {
      render(<ConsoleSidebar />);
      fireEvent.click(screen.getByRole('button', { name: /search papers/i }));
      const backdrop = screen.getByRole('dialog').closest('.fixed.inset-0')!.firstElementChild!;
      fireEvent.click(backdrop);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('toggles with Cmd/Ctrl+K', async () => {
      render(<ConsoleSidebar />);
      fireEvent.keyDown(window, { key: 'k', metaKey: true });
      expect(await screen.findByTestId('search-bar')).toBeTruthy();
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it.each(['/console', '/console/saved', '/console/projects/42', '/console/settings'])(
    'provides home and search on %s', path => {
      pathname = path;
      render(<ConsoleSidebar />);
      const home = screen.getByRole('link', { name: 'Home' });
      expect(home.getAttribute('href')).toBe('/console');
      expect(home.getAttribute('aria-current')).toBe(path === '/console' ? 'page' : null);
      expect(screen.getByRole('button', { name: /search papers/i })).toBeTruthy();
      fireEvent.keyDown(window, { key: 'k', metaKey: true });
      expect(screen.getByRole('dialog')).toBeTruthy();
    },
  );
});
