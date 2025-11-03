'use client';

import { X, Heart, Bookmark, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BottomBarProps {
  onSkip: () => void;
  onHot: () => void;
  onBookmark: () => void;
  onQuickSave?: () => void;
  disabled?: boolean;
}

export default function BottomBar({ onSkip, onHot, onBookmark, onQuickSave, disabled }: BottomBarProps) {
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50">
      <div className="bg-background/95 backdrop-blur-sm border border-border rounded-full shadow-2xl p-3 sm:p-4">
        <div className="flex items-center justify-center gap-2 sm:gap-3">
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 sm:h-13 sm:w-13 rounded-full border-2 hover:bg-red-50 hover:border-red-500 hover:text-red-500 transition-all"
            onClick={onSkip}
            disabled={disabled}
            title="Skip"
          >
            <X className="h-5 w-5 sm:h-6 sm:w-6" />
          </Button>

          {onQuickSave && (
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 sm:h-11 sm:w-11 rounded-full border-2 hover:bg-yellow-50 hover:border-yellow-500 hover:text-yellow-600 transition-all"
              onClick={onQuickSave}
              disabled={disabled}
              title="Quick save to default project"
            >
              <Star className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          )}

          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 sm:h-11 sm:w-11 rounded-full border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-500 transition-all"
            onClick={onBookmark}
            disabled={disabled}
            title="Choose project"
          >
            <Bookmark className="h-4 w-4 sm:h-5 sm:w-5" />
          </Button>

          <Button
            variant="default"
            size="icon"
            className="h-11 w-11 sm:h-13 sm:w-13 rounded-full bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg transition-all"
            onClick={onHot}
            disabled={disabled}
            title="Mark as hot"
          >
            <Heart className="h-5 w-5 sm:h-6 sm:w-6 fill-current" />
          </Button>
        </div>
      </div>
    </div>
  );
}
