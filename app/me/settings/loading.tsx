export default function SettingsLoading() {
  return (
    <div
      className="container mx-auto px-4 py-8 max-w-2xl h-[calc(100vh-var(--header-offset,3.5rem))] flex flex-col gap-6"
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

      <div className="h-8 w-32 rounded shimmer" />

      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="border rounded-lg p-6 space-y-4">
          <div className="h-5 w-40 rounded shimmer" />
          <div className="h-4 w-full rounded shimmer" />
          <div className="h-4 w-3/4 rounded shimmer" />
          <div className="h-10 w-full rounded shimmer" />
        </div>
      ))}
    </div>
  );
}
