import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Creating a Deck",
  description: "Build a focused stack of papers from an author, topic, journal, or keyword search.",
};

export default function CreatingADeckPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Creating a Deck</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        A Deck is a focused, finite stack of papers built around a single source — an author, a topic, a journal, or any keyword combination — that you swipe through from start to finish.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/new_deck.jpg"
          alt="Create a New Deck page with a unified search bar"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>What is a Deck?</h2>
      <p>
        The general feed gives you a personalised stream of papers based on your seed categories and interaction history. A <strong>Deck</strong> is different: it&rsquo;s a contained, finite set of papers from one specific source. Decks are ideal when you want to be systematic — reading everything from a specific author, catching up on a conference, or exploring a research niche end to end.
      </p>

      <h2>How to create a Deck</h2>
      <ol>
        <li>Click <strong>+ New Deck</strong> from the Decks page.</li>
        <li>
          Type in the search bar. You can search by author name, topic, journal, institution, or keyword — all in one place.
        </li>
        <li>
          Select a suggestion from the autocomplete dropdown, or choose <em>Search papers containing &ldquo;&hellip;&rdquo;</em> for a freetext keyword search.
        </li>
      </ol>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/new_deck_autocomplete.jpg"
          alt="Autocomplete dropdown showing matching authors with paper counts when typing a name"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <ol start={4}>
        <li>
          Review the paper list. Use <strong>Sort by</strong> to order by Citations, Newest, or other criteria. Tick <strong>Include seen</strong> to include papers you&rsquo;ve already swiped before.
        </li>
        <li>Click <strong>Create Deck</strong>. The deck builds instantly and opens for swiping.</li>
      </ol>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/new_deck_results.jpg"
          alt="Deck preview showing papers sorted by citations with a Create Deck button"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <h2>What you can search for</h2>

      <h3>Authors</h3>
      <p>
        Type an author&rsquo;s name to see matching researchers with their paper counts and affiliations. Selecting an author builds a deck of all their indexed papers. For common names, the autocomplete distinguishes between researchers by institution.
      </p>

      <h3>Topics and keywords</h3>
      <p>
        Type a research topic or keyword phrase. PaperSwipe matches against titles, abstracts, and OpenAlex topic tags. Use the <em>Search papers containing &ldquo;&hellip;&rdquo;</em> option for exact phrase search across the full 474M paper database.
      </p>

      <h3>Journals, conferences, and institutions</h3>
      <p>
        Type a venue name (e.g. <code>NeurIPS</code>, <code>Nature</code>, <code>arXiv</code>, <code>CVPR</code>) or an institution (e.g. <code>MIT</code>, <code>Stanford</code>, <code>DeepMind</code>) to pull papers from that specific source.
      </p>

      <h2>Managing Decks</h2>
      <p>
        Your saved Decks appear as tabs at the top of the Decks page. You can resume a partially-swiped Deck at any time — progress is saved automatically. Delete a Deck when you&rsquo;re done with it.
      </p>

      <WikiPagination slug="creating-a-deck" />
    </article>
  );
}
