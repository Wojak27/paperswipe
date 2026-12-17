import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Reading Progress Tracker",
  description: "Track how far you've read each paper across all your collections.",
};

export default function ProgressTrackingPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Reading Progress Tracker</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        PaperSwipe automatically remembers how far you&rsquo;ve read each paper — so you always know what&rsquo;s been read, what&rsquo;s in progress, and what&rsquo;s untouched.
      </p>

      <h2>How progress is tracked</h2>
      <p>
        As you scroll through a PDF, PaperSwipe records the furthest page you&rsquo;ve reached. This is stored per-paper across your account, so your progress is preserved whether you switch from phone to laptop or come back to a paper weeks later.
      </p>

      <h2>Where to see progress</h2>
      <p>
        Inside any <strong>Collection</strong>, each paper in the list shows a thin progress bar underneath its title. The bar fills from left to right as you read:
      </p>
      <ul>
        <li><strong>Empty bar</strong> — paper not yet opened.</li>
        <li><strong>Partial bar</strong> — reading in progress. The percentage reflects <em>pages reached / total pages</em>.</li>
        <li><strong>Full bar</strong> — you&rsquo;ve scrolled to the last page at least once.</li>
      </ul>

      <h2>Resuming where you left off</h2>
      <p>
        When you reopen a paper, the PDF viewer automatically jumps to the last page you were on. No need to remember where you stopped.
      </p>

      <h2>Sorting by progress</h2>
      <p>
        In a collection, use the <strong>Sort</strong> dropdown to order papers by:
      </p>
      <ul>
        <li><strong>Most read</strong> — papers closest to 100% first. Useful for finishing things off.</li>
        <li><strong>Least read</strong> — papers you haven&rsquo;t started first. Useful for picking what to read next.</li>
      </ul>

      <h2>Resetting progress</h2>
      <p>
        To reset the progress for a paper (e.g., if you want to re-read it fresh), open the paper&rsquo;s context menu and select <strong>Reset reading progress</strong>.
      </p>

      <WikiPagination slug="progress-tracking" />
    </article>
  );
}
