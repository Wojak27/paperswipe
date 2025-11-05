'use client';

import * as React from "react";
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

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-black/80"
        onClick={() => onOpenChange?.(false)}
      />
      {children}
    </div>
  );
};

const SheetContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { side?: 'bottom' | 'top' | 'left' | 'right' }
>(({ side = 'bottom', className, children, ...props }, ref) => {
  const sideClasses = {
    bottom: 'bottom-0 left-0 right-0 rounded-t-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom duration-300',
    top: 'top-0 left-0 right-0 rounded-b-2xl',
    left: 'left-0 top-0 bottom-0 w-3/4 rounded-r-2xl',
    right: 'right-0 top-0 bottom-0 w-3/4 rounded-l-2xl',
  };

  const wrapperClasses = {
    bottom: 'fixed bottom-0 left-0 right-0 z-50 flex justify-center',
    top: '',
    left: '',
    right: '',
  };

  const content = (
    <div
      ref={ref}
      className={cn(
        "bg-background p-6 shadow-lg transition ease-in-out",
        side === 'bottom' ? 'w-full max-w-3xl rounded-t-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom duration-300' : sideClasses[side],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );

  if (side === 'bottom') {
    return (
      <div className={wrapperClasses[side]}>
        {content}
      </div>
    );
  }

  return content;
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

export { Sheet, SheetContent, SheetHeader, SheetTitle };
