/**
 * Debug Mode Utilities
 *
 * Provides functions to enable/disable debug mode and check if it's active.
 * Debug mode shows additional testing features like manual confetti triggers.
 */

import { useState, useCallback } from 'react';

const DEBUG_MODE_KEY = 'tinder_arxiv_debug_mode';

/**
 * Check if debug mode is currently enabled
 */
export function isDebugMode(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    return localStorage.getItem(DEBUG_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Enable debug mode
 */
export function enableDebugMode(): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(DEBUG_MODE_KEY, 'true');
    console.log('[Debug] Debug mode enabled');
  } catch (e) {
    console.error('[Debug] Failed to enable debug mode:', e);
  }
}

/**
 * Disable debug mode
 */
export function disableDebugMode(): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.removeItem(DEBUG_MODE_KEY);
    console.log('[Debug] Debug mode disabled');
  } catch (e) {
    console.error('[Debug] Failed to disable debug mode:', e);
  }
}

/**
 * Toggle debug mode on/off
 */
export function toggleDebugMode(): boolean {
  const currentState = isDebugMode();

  if (currentState) {
    disableDebugMode();
  } else {
    enableDebugMode();
  }

  return !currentState;
}

/**
 * Hook to use debug mode state in React components
 */
export function useDebugMode(): [boolean, () => void] {
  const [debugMode, setDebugMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isDebugMode();
  });

  const toggle = useCallback(() => {
    if (typeof window === 'undefined') return;
    const newState = toggleDebugMode();
    setDebugMode(newState);
  }, []);

  return [debugMode, toggle];
}
