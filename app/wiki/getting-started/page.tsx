import type { Metadata } from "next";
import Link from "next/link";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Getting Started",
  description: "Start browsing papers, create an account, and make your first swipe on PaperSwipe.",
};

export default function GettingStartedPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Getting Started</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Everything you need to go from zero to your first saved paper in under five minutes.
      </p>

      <h2>1. Browse without an account</h2>
      <p>
        You don&rsquo;t need an account to start using PaperSwipe. Head to{" "}
        <Link href="/console/deck" className="text-teal-600 dark:text-teal-400">
          /console/deck
        </Link>{" "}
        and you can immediately swipe through abstracts from arXiv, bioRxiv, medRxiv, and thousands of other sources. An account is only required when you want to save papers to a collection.
      </p>

      <h2>2. Create an account</h2>
      <p>
        Click <strong>Sign in</strong> in the top navigation and sign in with Google or your email address.
      </p>

      <h2>3. Your first swipe</h2>
      <p>
        Go to the{" "}
        <Link href="/console/deck" className="text-teal-600 dark:text-teal-400">
          Deck
        </Link>{" "}
        and start reading abstracts. Click <strong>SAVE</strong> or <strong>REVIEW</strong> to add a paper to your 24-hour review queue, or <strong>SKIP</strong> to move on. You can go through 50 papers in under 10 minutes.
      </p>

      <h2>4. Check your Review queue</h2>
      <p>
        After swiping, head to the{" "}
        <Link href="/hot" className="text-teal-600 dark:text-teal-400">
          Review
        </Link>{" "}
        tab to see the papers you saved. Papers here expire after 24 hours — this is intentional. Open the PDF, skim it, and either move it to a collection or let it expire. No backlog, no guilt.
      </p>

      <h2>Next steps</h2>
      <ul>
        <li>
          <Link href="/wiki/creating-a-deck" className="text-teal-600 dark:text-teal-400">
            Create a Deck
          </Link>{" "}
          to swipe through papers from a specific conference or author
        </li>
        <li>
          <Link href="/wiki/projects" className="text-teal-600 dark:text-teal-400">
            Set up a Collection
          </Link>{" "}
          to organise papers by topic or chapter
        </li>
      </ul>

      <WikiPagination slug="getting-started" />
    </article>
  );
}
