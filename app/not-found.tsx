import { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page Not Found',
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900 flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <Link href="/" className="inline-block mb-8">
          <img
            src="/icon-192.png"
            alt="PaperSwipe"
            className="h-20 w-20 mx-auto opacity-50"
          />
        </Link>

        <p className="text-sm text-muted-foreground mb-2">Error 404</p>
        <h1 className="text-5xl font-bold bg-gradient-to-r from-slate-800 to-slate-500 bg-clip-text text-transparent mb-4">
          Oops!
        </h1>

        <p className="text-xl text-foreground mb-2">You swiped too far</p>
        <p className="text-muted-foreground mb-8">
          This page got lost in the paper stack. Let&apos;s get you back on track.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/"
            className="px-6 py-3 bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white rounded-lg font-medium transition-all"
          >
            Back to Home
          </Link>
          <Link
            href="/console/deck"
            className="px-6 py-3 border border-border hover:bg-accent rounded-lg font-medium transition-colors"
          >
            Go to Deck
          </Link>
        </div>
      </div>
    </div>
  );
}
