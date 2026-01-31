import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

function PaperListItemSkeleton() {
  return (
    <div className="border rounded-lg p-3 space-y-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <div className="flex gap-2 pt-1">
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-7 w-14" />
      </div>
    </div>
  )
}

function PaperListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="p-4 space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <PaperListItemSkeleton key={i} />
      ))}
    </div>
  )
}

function PdfViewerSkeleton() {
  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="p-4 bg-muted/20 space-y-4">
        {/* Paper details card */}
        <div className="bg-background border rounded-lg p-6 space-y-4">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
          <div className="pt-4 border-t space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
        {/* PDF placeholder */}
        <div className="flex items-center justify-center h-[400px] bg-muted/30 rounded-lg border border-dashed">
          <Skeleton className="h-8 w-32" />
        </div>
      </div>
    </div>
  )
}

function MetadataSkeleton() {
  return (
    <div className="p-4 space-y-4">
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <div className="flex gap-2">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <div className="pt-4 border-t space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  )
}

function ReferenceSkeleton() {
  return (
    <div className="p-2 space-y-2">
      <Skeleton className="h-4 w-full" />
      <div className="flex gap-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-12" />
      </div>
    </div>
  )
}

function ReferencesSectionSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <ReferenceSkeleton key={i} />
      ))}
    </div>
  )
}

function SwipeCardSkeleton() {
  return (
    <div className="w-full h-full bg-card border border-border shadow-xl overflow-hidden rounded-2xl flex flex-col">
      {/* Title */}
      <div className="p-4 sticky top-0 bg-card z-10 space-y-2">
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-6 w-3/5" />
      </div>

      <div className="flex-1 p-4 pt-0 space-y-4">
        {/* Category */}
        <Skeleton className="h-4 w-1/3" />

        {/* Citation count */}
        <Skeleton className="h-4 w-24" />

        {/* Source badge row */}
        <div className="flex gap-2">
          <Skeleton className="h-6 w-20 rounded" />
          <Skeleton className="h-6 w-16 rounded" />
        </div>

        {/* Author tags */}
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-32 rounded-full" />
        </div>

        {/* Abstract lines */}
        <div className="space-y-2 pt-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    </div>
  )
}

export {
  Skeleton,
  PaperListItemSkeleton,
  PaperListSkeleton,
  PdfViewerSkeleton,
  MetadataSkeleton,
  ReferenceSkeleton,
  ReferencesSectionSkeleton,
  SwipeCardSkeleton,
}
