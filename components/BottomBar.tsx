'use client';

import { X, Bookmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Image from 'next/image';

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
            className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 dark:hover:bg-red-950/30 transition-all rounded-xl"
            onClick={onSkip}
            disabled={disabled}
          >
            <X className="h-8 w-8" />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">SKIP</span>
              <span className="text-[10px] sm:text-xs text-muted-foreground">Press X</span>
            </div>
          </Button>

          {/* Save Button */}
          <Button
            variant="outline"
            className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 dark:hover:bg-blue-950/30 transition-all rounded-xl"
            onClick={onBookmark}
            disabled={disabled}
          >
            <Bookmark className="h-8 w-8" />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">SAVE</span>
              <span className="text-[10px] sm:text-xs text-muted-foreground">Press S</span>
            </div>
          </Button>

          {/* Interested Button */}
          <Button
            variant="default"
            className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
            onClick={onHot}
            disabled={disabled}
          >
            <div className="relative h-8 w-8" style={{
              WebkitMaskImage: 'url(/papers-icon.svg)',
              maskImage: 'url(/papers-icon.svg)',
              WebkitMaskSize: 'contain',
              maskSize: 'contain',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
              backgroundColor: 'white'
            }} />
            <div className="flex flex-col items-center gap-0.5">
              <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">INTERESTED</span>
              <span className="text-[10px] sm:text-xs text-white/80">Press I</span>
            </div>
          </Button>
        </div>
      </div>
    </div>
  );
}
