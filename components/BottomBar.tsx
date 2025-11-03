'use client';

import { ArrowLeft, Heart, Bookmark } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface BottomBarProps {
  onSkip: () => void;
  onHot: () => void;
  onBookmark: () => void;
  disabled?: boolean;
}

export default function BottomBar({ onSkip, onHot, onBookmark, disabled }: BottomBarProps) {
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border p-4 safe-area-inset-bottom">
      <div className="container mx-auto max-w-lg flex items-center justify-center gap-4">
        <Button
          variant="outline"
          size="icon"
          className="h-14 w-14 rounded-full"
          onClick={onSkip}
          disabled={disabled}
        >
          <ArrowLeft className="h-6 w-6" />
        </Button>

        <Button
          variant="outline"
          size="icon"
          className="h-12 w-12 rounded-full"
          onClick={onBookmark}
          disabled={disabled}
        >
          <Bookmark className="h-5 w-5" />
        </Button>

        <Button
          variant="default"
          size="icon"
          className="h-14 w-14 rounded-full bg-red-500 hover:bg-red-600 text-white"
          onClick={onHot}
          disabled={disabled}
        >
          <Heart className="h-6 w-6 fill-current" />
        </Button>
      </div>
    </div>
  );
}
