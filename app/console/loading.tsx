// Minimal loading indicator — avoids distracting skeletons while server components render.
// Console views restore cached data instantly on mount via consoleCacheStore.
export default function ConsoleLoading() {
  return (
    <div className="w-full">
      <div
        className="h-0.5 bg-primary/40"
        style={{
          animation: 'consoleLoadBar 1.2s ease-in-out infinite',
        }}
      />
      <style>{`
        @keyframes consoleLoadBar {
          0% { width: 0%; margin-left: 0%; }
          50% { width: 60%; margin-left: 20%; }
          100% { width: 0%; margin-left: 100%; }
        }
      `}</style>
    </div>
  );
}
