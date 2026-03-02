import type { Metadata } from "next";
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

      <h2>How it works</h2>
      <p>
        When you swipe right on a paper, it lands in your <strong>Review queue</strong>. Papers in Review expire automatically after <strong>24 hours</strong>. Before they expire, you open the PDF, skim it, and make a decision:
      </p>
      <ol>
        <li>
          <strong>Save to a project</strong> — the paper is worth keeping. Move it to a project for deeper reading and annotation.
        </li>
        <li>
          <strong>Dismiss</strong> — the abstract looked interesting, but the full paper isn&rsquo;t what you needed. Let it expire without guilt.
        </li>
      </ol>

      <h2>Why 24 hours?</h2>
      <p>
        Most reference managers and bookmark tools fail because they have no pressure to act. Papers pile up indefinitely, creating an anxiety-inducing backlog.
      </p>
      <p>
        The 24-hour expiry changes this dynamic. You know that if you don&rsquo;t look at a paper today, it&rsquo;s gone — so you actually open it. And because you&rsquo;re only deciding whether to <em>save it to a project</em> (not read it fully right now), the bar is low. Skim the introduction and conclusion; 2 minutes is enough.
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
