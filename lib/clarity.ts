/**
 * Microsoft Clarity - type-safe wrapper.
 * All calls are fire-and-forget with no-op fallback when:
 *   - Running on the server (SSR)
 *   - Clarity script is not loaded (ad blocker / missing env var)
 */

declare global {
  interface Window {
    clarity?: (method: string, ...args: string[]) => void;
  }
}

function getClarity(): ((method: string, ...args: string[]) => void) | null {
  if (typeof window === 'undefined') return null;
  return window.clarity ?? null;
}

/** Fire a custom event visible in Clarity's event dashboard */
export function trackEvent(name: string): void {
  getClarity()?.('event', name);
}

/** Set a custom tag (key-value pair) on the current session */
export function setTag(key: string, value: string): void {
  getClarity()?.('set', key, value);
}

/** Identify the current user (links Clarity sessions to your user ID) */
export function identifyUser(userId: string): void {
  getClarity()?.('identify', userId);
}
