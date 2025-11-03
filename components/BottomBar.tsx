'use client';

import { X, Heart, Bookmark } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BottomBarProps {
  onSkip: () => void;
  onHot: () => void;
  onBookmark: () => void;
  disabled?: boolean;
}

export default function BottomBar({ onSkip, onHot, onBookmark, disabled }: BottomBarProps) {
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
      <div className="bg-background/95 backdrop-blur-sm border border-border rounded-full shadow-2xl p-3 sm:p-4">
        <div className="flex items-center justify-center gap-3 sm:gap-4">
          <Button
            variant="outline"
            size="icon"
            className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 transition-all"
            onClick={onSkip}
            disabled={disabled}
          >
            <X className="h-6 w-6 sm:h-7 sm:w-7" />
          </Button>

          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 sm:h-12 sm:w-12 rounded-full border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-500 transition-all"
            onClick={onBookmark}
            disabled={disabled}
          >
            <Bookmark className="h-4 w-4 sm:h-5 sm:w-5" />
          </Button>

          <Button
            variant="default"
            size="icon"
            className="h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg transition-all"
            onClick={onHot}
            disabled={disabled}
          >
            <Heart className="h-5 w-5 sm:h-6 sm:w-6 fill-current" />
          </Button>
        </div>
      </div>
    </div>
  );
}
