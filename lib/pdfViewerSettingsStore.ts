import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ScrollDirection = 'vertical' | 'horizontal';
export type SpreadMode = 'single' | 'two-page';

interface PdfViewerSettings {
  scrollDirection: ScrollDirection;
  spreadMode: SpreadMode;
  zoomLevel: number;
}

interface PdfViewerSettingsState extends PdfViewerSettings {
  setScrollDirection: (direction: ScrollDirection) => void;
  setSpreadMode: (mode: SpreadMode) => void;
  setZoomLevel: (level: number) => void;
}

const DEFAULT_SETTINGS: PdfViewerSettings = {
  scrollDirection: 'vertical',
  spreadMode: 'single',
  zoomLevel: 1,
};

export const usePdfViewerSettingsStore = create<PdfViewerSettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,

      setScrollDirection: (scrollDirection: ScrollDirection) => set({ scrollDirection }),
      setSpreadMode: (spreadMode: SpreadMode) => set({ spreadMode }),
      setZoomLevel: (zoomLevel: number) => set({ zoomLevel }),
    }),
    {
      name: 'paperswipe-pdf-viewer-settings',
      partialize: (state) => ({
        scrollDirection: state.scrollDirection,
        spreadMode: state.spreadMode,
        zoomLevel: state.zoomLevel,
      }),
    }
  )
);
