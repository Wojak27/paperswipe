import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Browsing & Saving Papers",
  description: "Swipe through abstracts and save papers to your review queue.",
};

export default function BrowsingPapersPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Browsing & Saving Papers</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The swipe interface is the core of PaperSwipe. Here&rsquo;s how to get the most out of it.
      </p>

      <h2>The swipe interface</h2>
      <p>
        Each card in the Deck shows the paper&rsquo;s title, authors, venue, date, and abstract. Read the abstract, then decide:
      </p>
      <ul>
        <li>
          <strong>Swipe right / click the checkmark</strong> — save the paper to your 24-hour Review queue for a closer look.
        </li>
        <li>
          <strong>Swipe left / click the X</strong> — skip the paper. It won&rsquo;t appear in your feed again for at least 30 days.
        </li>
        <li>
          <strong>Click the bookmark icon</strong> — bookmark the paper without adding it to Review. Useful for papers you want to keep track of but don&rsquo;t need to read right now.
        </li>
      </ul>

      <h2>Keyboard shortcuts</h2>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><code>→</code> or <code>L</code></td>
            <td>Save to Review (right swipe)</td>
          </tr>
          <tr>
            <td><code>←</code> or <code>J</code></td>
            <td>Skip (left swipe)</td>
          </tr>
          <tr>
            <td><code>B</code></td>
            <td>Bookmark</td>
          </tr>
          <tr>
            <td><code>Space</code></td>
            <td>Expand / collapse abstract</td>
          </tr>
          <tr>
            <td><code>O</code></td>
            <td>Open paper on source website</td>
          </tr>
        </tbody>
      </table>

      <h2>The personalised feed vs. a Deck</h2>
      <p>
        The default feed is personalised to your seed categories and interaction history — papers you&rsquo;ve saved are used to surface similar work. If you want to explore a specific area systematically instead, create a{" "}
        <a href="/wiki/creating-a-deck" className="text-teal-600 dark:text-teal-400">Deck</a>.
      </p>

      <h2>Daily quota</h2>
      <p>
        Free accounts can save up to <strong>10 papers per day</strong> to Review and bookmark up to <strong>5 papers per day</strong>. Pro accounts have no limits. Quotas reset at midnight UTC.
      </p>

      <h2>Undoing a swipe</h2>
      <p>
        If you accidentally skip a paper, tap the <strong>Undo</strong> button that appears briefly after each swipe, or press <code>Ctrl+Z</code> / <code>Cmd+Z</code>.
      </p>

      <WikiPagination slug="browsing-papers" />
    </article>
  );
}
