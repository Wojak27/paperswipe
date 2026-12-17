import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "The 24-Hour Review Queue",
  description: "Understand how the review queue keeps your reading list from going stale.",
};

export default function ReviewQueuePage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">The 24-Hour Review Queue</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The Review queue is a short-lived reading list that forces a decision — it&rsquo;s the mechanism that prevents &ldquo;I&rsquo;ll read it later&rdquo; from becoming never.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/Review_process.jpg"
          alt="PaperSwipe Review queue showing a saved paper with a 23h 36min countdown and inline PDF viewer"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>How it works</h2>
      <p>
        When you save a paper (SAVE or REVIEW button in the Deck), it lands in your <strong>Review queue</strong>. Each paper shows exactly how much time remains — for example, <em>23h 36min left</em>. Before they expire, open the PDF, skim it, and choose what to do:
      </p>
      <ul>
        <li>
          <strong>Collection</strong> — move the paper to one of your collections for deeper reading and annotation.
        </li>
        <li>
          <strong>Bookmark</strong> — add it to your permanent bookmark list without committing to a collection yet.
        </li>
        <li>
          <strong>Share</strong> — copy a link to the paper.
        </li>
        <li>
          <strong>Remove</strong> — dismiss the paper and clear it from your queue.
        </li>
      </ul>
      <p>
        Enable <strong>Always show PDF</strong> (toggle in the top-right) to have the inline PDF reader open automatically whenever you click a paper in the queue.
      </p>

      <h2>Why 24 hours?</h2>
      <p>
        Most reference managers and bookmark tools fail because they have no pressure to act. Papers pile up indefinitely, creating an anxiety-inducing backlog.
      </p>
      <p>
        The 24-hour expiry changes this dynamic. You know that if you don&rsquo;t look at a paper today, it&rsquo;s gone — so you actually open it. And because you&rsquo;re only deciding whether to <em>save it to a collection</em> (not read it fully right now), the bar is low. Skim the introduction and conclusion; 2 minutes is enough.
      </p>

      <h2>What happens when a paper expires?</h2>
      <p>
        Expired papers are removed from your Review queue and won&rsquo;t appear in your feed again for at least 30 days. You can still find them by searching — they&rsquo;re not deleted from the database, just cleared from your active list.
      </p>

      <h2>Extending the expiry</h2>
      <p>
        If you&rsquo;re busy and know you won&rsquo;t get to a paper today, you can <strong>extend</strong> it by 24 hours from the Review screen. This is intentionally limited to one extension per paper — use it sparingly.
      </p>

      <h2>Review vs. Bookmarks</h2>
      <p>
        Bookmarks are a separate, permanent list. Use them for papers you want to remember but don&rsquo;t need to read imminently — things like related work you&rsquo;ll check when writing a paper. Bookmarks don&rsquo;t expire.
      </p>

      <WikiPagination slug="review-queue" />
    </article>
  );
}
