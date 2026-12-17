import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Search Tips",
  description: "Get the most out of PaperSwipe's search across 474 million papers.",
};

export default function SearchPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Search Tips</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        PaperSwipe searches across 474 million papers from thousands of journals, conferences, and preprint servers via the OpenAlex database.
      </p>

      <h2>Keyword search</h2>
      <p>
        Type any combination of words into the search bar. PaperSwipe matches against titles and abstracts. Results are ranked by relevance by default.
      </p>

      <h2>Sorting results</h2>
      <p>
        Use the sort control to order results by:
      </p>
      <ul>
        <li><strong>Relevance</strong> — best match to your query (default).</li>
        <li><strong>Date</strong> — most recently published first.</li>
        <li><strong>Citations</strong> — most-cited papers first.</li>
      </ul>

      <h2>Searching by author, topic, or venue</h2>
      <p>
        The most reliable way to search by author, topic, journal, or institution is through the <strong>Deck creation</strong> flow. When you create a new deck, the search bar autocompletes to author names, topic labels, venues, and institutions — select one to build a focused deck of papers from that source.
      </p>

      <h2>Searching within a collection</h2>
      <p>
        The search bar inside a collection searches only the papers in that collection. Use the top-level Deck search to search the full 474M paper database.
      </p>

      <WikiPagination slug="search" />
    </article>
  );
}
