'use client';

import { useEffect, useCallback } from 'react';

const STORAGE_KEY = 'paperswipe-project-selection';

interface ProjectSelection {
  projectId: string;
  paperId: string | null;
  timestamp: number;
}

/**
 * Hook to persist and restore project/paper selection
 */
export function useProjectSelection(projectId: string) {
  // Save the current selection
  const saveSelection = useCallback((paperId: string | null) => {
    try {
      const selection: ProjectSelection = {
        projectId,
        paperId,
        timestamp: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
    } catch (error) {
      console.error('Failed to save project selection:', error);
    }
  }, [projectId]);

  // Get the saved paper ID for this project
  const getSavedPaperId = useCallback((): string | null => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return null;

      const selection: ProjectSelection = JSON.parse(stored);

      // Only return if it's for the same project and not too old (7 days)
      const maxAge = 7 * 24 * 60 * 60 * 1000;
      if (selection.projectId === projectId && Date.now() - selection.timestamp < maxAge) {
        return selection.paperId;
      }
      return null;
    } catch (error) {
      console.error('Failed to get saved project selection:', error);
      return null;
    }
  }, [projectId]);

  return {
    saveSelection,
    getSavedPaperId,
  };
}

/**
 * Get the last selected project ID (for navigation)
 */
export function getLastSelectedProjectId(): string | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    const selection: ProjectSelection = JSON.parse(stored);

    // Only return if not too old (7 days)
    const maxAge = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - selection.timestamp < maxAge) {
      return selection.projectId;
    }
    return null;
  } catch (error) {
    return null;
  }
}
