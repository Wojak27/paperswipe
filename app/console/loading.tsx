export default function MeLoading() {
  return (
    <div
      className="w-full h-[calc(100vh-var(--header-offset,3.5rem))] px-4 py-4 flex flex-col gap-4"
      style={{ animation: 'skeletonFadeIn 0.3s ease-out' }}
    >
      <style>{`
        @keyframes skeletonFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .shimmer {
          background: linear-gradient(90deg, hsl(var(--muted)) 25%, hsl(var(--muted-foreground) / 0.08) 50%, hsl(var(--muted)) 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s ease-in-out infinite;
        }
      `}</style>

      {/* Header bar skeleton */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 rounded shimmer" />
          <div className="h-5 w-40 rounded shimmer" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded shimmer" />
          <div className="h-8 w-20 rounded shimmer" />
        </div>
      </div>

      {/* Controls bar skeleton */}
      <div className="flex items-center gap-2 pb-2 border-b">
        <div className="h-8 w-16 rounded shimmer" />
        <div className="h-4 w-20 rounded shimmer" />
        <div className="h-8 w-16 rounded shimmer" />
      </div>

      {/* Two-column layout skeleton */}
      <div className="flex gap-4 flex-1 min-h-0">
        {/* Paper list skeleton */}
        <div className="w-80 space-y-3 flex-shrink-0 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="border rounded-lg p-3 space-y-2">
              <div className="h-4 w-full rounded shimmer" />
              <div className="h-4 w-3/4 rounded shimmer" />
              <div className="h-3 w-1/2 rounded shimmer" />
              <div className="flex gap-2">
                <div className="h-5 w-16 rounded-full shimmer" />
                <div className="h-5 w-12 rounded-full shimmer" />
              </div>
            </div>
          ))}
        </div>

        {/* PDF viewer skeleton */}
        <div className="flex-1 hidden md:block">
          <div className="h-full rounded-lg shimmer" />
        </div>
      </div>
    </div>
  );
}
