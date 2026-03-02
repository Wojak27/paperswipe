import type { Metadata } from "next";
import Image from "next/image";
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

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/deck_abstract.jpg"
          alt="PaperSwipe abstract card showing paper details with SKIP, SAVE, and REVIEW action buttons"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>The swipe interface</h2>
      <p>
        Each card shows the paper&rsquo;s title, authors, venue, date, citation count, and abstract. Read the abstract, then choose an action:
      </p>
      <ul>
        <li>
          <strong>SAVE</strong> (or swipe right) — save the paper to your 24-hour Review queue for a closer look.
        </li>
        <li>
          <strong>SKIP</strong> (or swipe left) — skip the paper. It won&rsquo;t appear in your feed again for at least 30 days.
        </li>
        <li>
          <strong>REVIEW</strong> — save to the Review queue and immediately open it for reading.
        </li>
        <li>
          <strong>Bookmark</strong> — save the paper to a permanent bookmark list without starting the 24-hour Review timer.
        </li>
      </ul>

      <h2>Paper links</h2>
      <p>
        Cards link directly to open-access sources. Buttons for <strong>Publisher Page</strong>, <strong>DOI</strong>, and <strong>Open Access PDF</strong> appear where available, alongside links to OpenAlex and arXiv.
      </p>

      <h2>PDF preview</h2>
      <p>
        Enable <strong>Always Load Preview</strong> (toggle in the top bar) to show the PDF inline alongside the abstract, so you can skim the figures and introduction without leaving the Deck.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/deck_paper.jpg"
          alt="PaperSwipe deck in split view with PDF loaded inline alongside paper metadata"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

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
            <td>SAVE (add to Review queue)</td>
          </tr>
          <tr>
            <td><code>←</code> or <code>J</code></td>
            <td>SKIP</td>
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
