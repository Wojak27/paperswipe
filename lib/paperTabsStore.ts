import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PaperTab {
  id: string;           // Unique tab ID
  paperId: string;      // OpenAlex work ID
  title: string;        // Paper title (truncated for display)
  addedAt: number;      // Timestamp for ordering
}

interface PaperTabsState {
  // State per project
  tabsByProject: Record<string, {
    tabs: PaperTab[];
    activeTabId: string | null;
  }>;

  // Actions
  getTabs: (projectId: string) => PaperTab[];
  getActiveTabId: (projectId: string) => string | null;
  addTab: (projectId: string, paperId: string, title: string) => void;
  removeTab: (projectId: string, tabId: string) => void;
  setActiveTab: (projectId: string, tabId: string | null) => void;
  reorderTabs: (projectId: string, fromIndex: number, toIndex: number) => void;
  clearTabs: (projectId: string) => void;
}

const MAX_TABS = 10;

// Helper to generate unique tab ID
const generateTabId = () => `tab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

// Helper to truncate title
const truncateTitle = (title: string, maxLength = 30) => {
  if (title.length <= maxLength) return title;
  return title.substring(0, maxLength - 3) + '...';
};

export const usePaperTabsStore = create<PaperTabsState>()(
  persist(
    (set, get) => ({
      tabsByProject: {},

      getTabs: (projectId: string) => {
        return get().tabsByProject[projectId]?.tabs || [];
      },

      getActiveTabId: (projectId: string) => {
        return get().tabsByProject[projectId]?.activeTabId || null;
      },

      addTab: (projectId: string, paperId: string, title: string) => {
        set((state) => {
          const projectState = state.tabsByProject[projectId] || { tabs: [], activeTabId: null };

          // Check if paper is already open in a tab
          const existingTab = projectState.tabs.find(t => t.paperId === paperId);
          if (existingTab) {
            // Just activate the existing tab
            return {
              tabsByProject: {
                ...state.tabsByProject,
                [projectId]: {
                  ...projectState,
                  activeTabId: existingTab.id,
                },
              },
            };
          }

          // Create new tab
          const newTab: PaperTab = {
            id: generateTabId(),
            paperId,
            title: truncateTitle(title),
            addedAt: Date.now(),
          };

          // Remove oldest tab if at limit
          let newTabs = [...projectState.tabs, newTab];
          if (newTabs.length > MAX_TABS) {
            // Remove the oldest tab (first in array)
            newTabs = newTabs.slice(1);
          }

          return {
            tabsByProject: {
              ...state.tabsByProject,
              [projectId]: {
                tabs: newTabs,
                activeTabId: newTab.id,
              },
            },
          };
        });
      },

      removeTab: (projectId: string, tabId: string) => {
        set((state) => {
          const projectState = state.tabsByProject[projectId];
          if (!projectState) return state;

          const tabIndex = projectState.tabs.findIndex(t => t.id === tabId);
          if (tabIndex === -1) return state;

          const newTabs = projectState.tabs.filter(t => t.id !== tabId);

          // If removing active tab, select adjacent tab
          let newActiveTabId = projectState.activeTabId;
          if (projectState.activeTabId === tabId) {
            if (newTabs.length === 0) {
              newActiveTabId = null;
            } else if (tabIndex >= newTabs.length) {
              // Was last tab, select new last
              newActiveTabId = newTabs[newTabs.length - 1].id;
            } else {
              // Select tab at same position
              newActiveTabId = newTabs[tabIndex].id;
            }
          }

          return {
            tabsByProject: {
              ...state.tabsByProject,
              [projectId]: {
                tabs: newTabs,
                activeTabId: newActiveTabId,
              },
            },
          };
        });
      },

      setActiveTab: (projectId: string, tabId: string | null) => {
        set((state) => {
          const projectState = state.tabsByProject[projectId];
          if (!projectState) {
            return {
              tabsByProject: {
                ...state.tabsByProject,
                [projectId]: { tabs: [], activeTabId: tabId },
              },
            };
          }

          return {
            tabsByProject: {
              ...state.tabsByProject,
              [projectId]: {
                ...projectState,
                activeTabId: tabId,
              },
            },
          };
        });
      },

      reorderTabs: (projectId: string, fromIndex: number, toIndex: number) => {
        set((state) => {
          const projectState = state.tabsByProject[projectId];
          if (!projectState) return state;

          const newTabs = [...projectState.tabs];
          const [movedTab] = newTabs.splice(fromIndex, 1);
          newTabs.splice(toIndex, 0, movedTab);

          return {
            tabsByProject: {
              ...state.tabsByProject,
              [projectId]: {
                ...projectState,
                tabs: newTabs,
              },
            },
          };
        });
      },

      clearTabs: (projectId: string) => {
        set((state) => ({
          tabsByProject: {
            ...state.tabsByProject,
            [projectId]: { tabs: [], activeTabId: null },
          },
        }));
      },
    }),
    {
      name: 'paperswipe-paper-tabs',
      // Only persist tabs for projects that have tabs
      partialize: (state) => ({
        tabsByProject: state.tabsByProject,
      }),
    }
  )
);
