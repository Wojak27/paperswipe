'use client';

import { FlipHorizontal, Menu } from 'lucide-react';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { Button } from './ui/button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Sheet, SheetContent } from './ui/sheet';

interface SwappableResizableLayoutProps {
  // Content
  leftContent: React.ReactNode;
  rightContent: React.ReactNode;

  // Layout preferences
  layout: 'list-left' | 'pdf-left';
  onLayoutSwap: () => void;

  // Panel sizing
  leftPanelSize?: number;
  rightPanelSize?: number;
  minLeftSize?: number;
  maxLeftSize?: number;
  minRightSize?: number;

  // Container styling variant
  variant?: 'sticky' | 'fixed-height';

  // Sticky variant options
  stickyTop?: string;
  minHeight?: string;
  maxHeight?: string;

  // Fixed height variant options
  height?: string;

  // Mobile behavior
  showMobileSheet?: boolean;
  mobileSheetContent?: React.ReactNode;
  mobileButtonLabel?: string;
  mobileButtonCount?: number;
  onMobileSheetChange?: (open: boolean) => void;

  // Additional styling
  className?: string;
}

export default function SwappableResizableLayout({
  leftContent,
  rightContent,
  layout,
  onLayoutSwap,
  leftPanelSize = 35,
  rightPanelSize = 65,
  minLeftSize = 25,
  maxLeftSize = 50,
  minRightSize = 50,
  variant = 'sticky',
  stickyTop = '120px',
  minHeight = '600px',
  maxHeight = 'calc(100vh-140px)',
  height = 'calc(100vh-250px)',
  showMobileSheet = false,
  mobileSheetContent,
  mobileButtonLabel = 'Items',
  mobileButtonCount,
  onMobileSheetChange,
  className = '',
}: SwappableResizableLayoutProps) {
  const isMobile = useMediaQuery('(max-width: 768px)');

  // Build className based on variant
  const containerClassName = variant === 'sticky'
    ? `hidden md:flex sticky rounded-lg border ${className}`
    : `hidden md:flex rounded-lg border ${className}`;

  // Build inline styles based on variant
  const containerStyle = variant === 'sticky'
    ? {
        top: stickyTop,
        minHeight: minHeight,
        maxHeight: maxHeight,
      }
    : {
        height: height,
      };

  // Swap button component
  const SwapButton = () => (
    <ResizableHandle className="relative w-1 bg-border hover:bg-primary/50 transition-colors group">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
        <Button
          onClick={onLayoutSwap}
          size="icon"
          variant="secondary"
          className="h-8 w-8 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
          title="Swap layout"
        >
          <FlipHorizontal className="h-4 w-4" />
        </Button>
      </div>
    </ResizableHandle>
  );

  // Mobile view
  if (isMobile && mobileSheetContent) {
    return (
      <div className="flex flex-col h-full">
        {/* Mobile toolbar */}
        {mobileButtonLabel && (
          <div className="flex items-center px-3 py-2 border-b bg-background shrink-0">
            <Button
              onClick={() => onMobileSheetChange?.(true)}
              variant="outline"
              size="sm"
            >
              <Menu className="h-4 w-4 mr-2" />
              {mobileButtonLabel}
              {mobileButtonCount !== undefined && ` (${mobileButtonCount})`}
            </Button>
          </div>
        )}

        {/* Full-screen content */}
        <div className="relative min-h-0 flex-1">
          {rightContent}
        </div>

        {/* Sheet with list */}
        <Sheet open={showMobileSheet} onOpenChange={onMobileSheetChange}>
          <SheetContent side="left" className="w-[85vw] p-0">
            <div className="p-4">
              {mobileSheetContent}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    );
  }

  // Desktop view
  return (
    <ResizablePanelGroup
      direction="horizontal"
      className={containerClassName}
      style={containerStyle}
    >
      {layout === 'list-left' ? (
        <>
          {/* Left content */}
          <ResizablePanel
            defaultSize={leftPanelSize}
            minSize={minLeftSize}
            maxSize={maxLeftSize}
          >
            <div className="h-full pr-3 overflow-hidden transition-all duration-200 ease-out">
              <div className="h-full overflow-y-auto">
                {leftContent}
              </div>
            </div>
          </ResizablePanel>

          <SwapButton />

          {/* Right content */}
          <ResizablePanel
            defaultSize={rightPanelSize}
            minSize={minRightSize}
          >
            <div className="h-full pl-3 overflow-hidden transition-all duration-200 ease-out">
              <div className="h-full overflow-y-auto">
                {rightContent}
              </div>
            </div>
          </ResizablePanel>
        </>
      ) : (
        <>
          {/* Right content on left */}
          <ResizablePanel
            defaultSize={rightPanelSize}
            minSize={minRightSize}
          >
            <div className="h-full pr-3 overflow-hidden transition-all duration-200 ease-out">
              <div className="h-full overflow-y-auto">
                {rightContent}
              </div>
            </div>
          </ResizablePanel>

          <SwapButton />

          {/* Left content on right */}
          <ResizablePanel
            defaultSize={leftPanelSize}
            minSize={minLeftSize}
            maxSize={maxLeftSize}
          >
            <div className="h-full pl-3 overflow-hidden transition-all duration-200 ease-out">
              <div className="h-full overflow-y-auto">
                {leftContent}
              </div>
            </div>
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}
