'use client';

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface SheetProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

const Sheet = ({ open, onOpenChange, children }: SheetProps) => {
  React.useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-black/80"
        onClick={() => onOpenChange?.(false)}
      />
      {children}
    </div>,
    document.body
  );
};

const SheetContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { side?: 'bottom' | 'top' | 'left' | 'right' }
>(({ side = 'bottom', className, children, ...props }, ref) => {
  const [isAnimating, setIsAnimating] = React.useState(false);

  React.useEffect(() => {
    setIsAnimating(true);
  }, []);

  const sidePositions = {
    bottom: 'fixed bottom-0 left-0 right-0 z-50',
    top: 'fixed top-0 left-0 right-0 z-50',
    left: 'fixed left-0 top-0 bottom-0 z-50',
    right: 'fixed right-0 top-0 bottom-0 z-50',
  };

  const sideStyles = {
    bottom: 'w-full max-w-3xl rounded-t-2xl max-h-[90vh] overflow-y-auto p-6 mx-auto',
    top: 'w-full max-w-3xl rounded-b-2xl p-6 mx-auto',
    left: 'h-full overflow-y-auto',
    right: 'h-full overflow-y-auto',
  };

  const animationClasses = {
    bottom: isAnimating ? 'translate-y-0' : 'translate-y-full',
    top: isAnimating ? 'translate-y-0' : '-translate-y-full',
    left: isAnimating ? 'translate-x-0' : '-translate-x-full',
    right: isAnimating ? 'translate-x-0' : 'translate-x-full',
  };

  return (
    <div className={sidePositions[side]}>
      <div
        ref={ref}
        className={cn(
          "bg-background shadow-lg transition-transform duration-300 ease-in-out",
          sideStyles[side],
          animationClasses[side],
          className
        )}
        {...props}
      >
        {children}
      </div>
    </div>
  );
});
SheetContent.displayName = "SheetContent";

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-2 text-left", className)}
    {...props}
  />
);
SheetHeader.displayName = "SheetHeader";

const SheetTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h2
    ref={ref}
    className={cn("text-lg font-semibold text-foreground", className)}
    {...props}
  />
));
SheetTitle.displayName = "SheetTitle";

const SheetDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = "SheetDescription";

export { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription };
