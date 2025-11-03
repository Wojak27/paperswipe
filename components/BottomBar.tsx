'use client';

import { X, Heart, Star, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BottomBarProps {
  onSkip: () => void;
  onHot: () => void;
  onBookmark: () => void;
  onQuickSave?: () => void;
  onSettings?: () => void;
  disabled?: boolean;
}

export default function BottomBar({ onSkip, onHot, onBookmark, onQuickSave, onSettings, disabled }: BottomBarProps) {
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
              className="h-11 w-11 sm:h-13 sm:w-13 rounded-full border-2 hover:bg-yellow-50 hover:border-yellow-500 hover:text-yellow-600 transition-all"
              onClick={onQuickSave}
              disabled={disabled}
              title="Quick save to default project"
            >
              <Star className="h-5 w-5 sm:h-6 sm:w-6" />
            </Button>
          )}

          {onSettings && (
            <Button
              variant="outline"
              size="icon"
              className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 hover:bg-blue-50 hover:border-blue-500 hover:text-blue-600 transition-all"
              onClick={onSettings}
              title="Settings"
            >
              <Settings className="h-6 w-6 sm:h-7 sm:w-7" />
            </Button>
          )}

          <Button
            variant="default"
            size="icon"
            className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl transition-all"
            onClick={onHot}
            disabled={disabled}
            title="Mark as hot"
          >
            <Heart className="h-7 w-7 sm:h-8 sm:w-8 fill-current" />
          </Button>
        </div>
      </div>
    </div>
  );
}
