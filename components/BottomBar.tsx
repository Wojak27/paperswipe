'use client';

import { X, Bookmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import { hapticFeedback } from '@/lib/haptics';

interface BottomBarProps {
  onSkip: () => void;
  onHot: () => void;
  onBookmark: () => void;
  disabled?: boolean;
}

export default function BottomBar({ onSkip, onHot, onBookmark, disabled }: BottomBarProps) {
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-full max-w-2xl px-4">
      <div className="bg-background/95 backdrop-blur-sm border border-border rounded-2xl shadow-2xl p-4">
        <div className="flex items-stretch justify-center gap-3">
          {/* Skip Button */}
          <Button
            variant="outline"
            className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 dark:hover:bg-red-950/30 transition-all rounded-xl"
            onClick={() => { hapticFeedback('medium'); onSkip(); }}
            disabled={disabled}
          >
            <X className="h-8 w-8 transition-transform group-hover:rotate-90 group-hover:scale-110 group-active:scale-90 group-active:rotate-180" />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">SKIP</span>
              <span className="text-xs text-muted-foreground hidden sm:inline">Press X</span>
            </div>
          </Button>

          {/* Save Button */}
          <Button
            variant="outline"
            className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 dark:hover:bg-blue-950/30 transition-all rounded-xl"
            onClick={() => { hapticFeedback('medium'); onBookmark(); }}
            disabled={disabled}
          >
            <Bookmark className="h-8 w-8" />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">SAVE</span>
              <span className="text-xs text-muted-foreground hidden sm:inline">Press S</span>
            </div>
          </Button>

          {/* Interested Button */}
          <Button
            variant="default"
            className="group flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 dark:from-slate-700 dark:to-slate-600 dark:hover:from-slate-600 dark:hover:to-slate-500 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
            onClick={() => { hapticFeedback('medium'); onHot(); }}
            disabled={disabled}
          >
            <Image
              src="/hot-paper-icon.ico"
              alt="Interested"
              width={32}
              height={32}
              className="brightness-0 invert transition-transform group-hover:scale-125 group-hover:rotate-12 group-active:scale-75 group-active:rotate-0"
            />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">INTERESTED</span>
              <span className="text-xs text-white/80 hidden sm:inline">Press I</span>
            </div>
          </Button>
        </div>
      </div>
    </div>
  );
}
