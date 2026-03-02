import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Creating a Deck",
  description: "Build a focused stack of papers from conferences, authors, or search queries.",
};

export default function CreatingADeckPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Creating a Deck</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        A Deck is a focused, finite stack of papers built around a single source — a conference, an author, a search query, or a topic — that you swipe through from start to finish.
      </p>

      <h2>What is a Deck?</h2>
      <p>
        PaperSwipe gives you two ways to discover papers. You can explore the general feed (personalised to your seed categories), or you can create a <strong>Deck</strong>: a contained set of papers from a specific place. Decks are ideal when you want to be systematic — for example, reading everything from a specific conference or catching up on a particular author&rsquo;s recent work.
      </p>

      <h2>How to create a Deck</h2>
      <ol>
        <li>
          Click <strong>Create Deck</strong> from the main navigation or the deck page.
        </li>
        <li>Choose a source type (see below).</li>
        <li>Configure the source — enter a conference name, author ID, search query, etc.</li>
        <li>Set an optional date range to limit results to recent papers.</li>
        <li>Click <strong>Build Deck</strong>. PaperSwipe fetches the papers and presents them as a swipeable stack.</li>
      </ol>

      <h2>Available source types</h2>

      <h3>Conference proceedings</h3>
      <p>
        Enter a venue name (e.g. <code>NeurIPS 2024</code>, <code>ICML</code>, <code>CVPR 2023</code>). PaperSwipe finds all papers indexed from that venue via OpenAlex.
      </p>

      <h3>Author</h3>
      <p>
        Enter an author&rsquo;s name or OpenAlex author ID to get all their recent publications. Useful for keeping up with specific researchers in your field.
      </p>

      <h3>Search query</h3>
      <p>
        A freetext query across titles, abstracts, and keywords. Combine terms with <code>AND</code>, <code>OR</code>, and <code>NOT</code>. Phrases go in quotes: <code>&quot;large language models&quot; AND reasoning</code>.
      </p>

      <h3>Journal or preprint server</h3>
      <p>
        Target a specific journal (e.g. <em>Nature</em>, <em>PLOS ONE</em>) or preprint server (arXiv, bioRxiv, medRxiv) to get the latest papers from that venue.
      </p>

      <h3>Topic or arXiv category</h3>
      <p>
        Use OpenAlex topic tags or arXiv category codes (e.g. <code>cs.AI</code>, <code>math.CO</code>, <code>q-bio.GN</code>) to target a precise research area.
      </p>

      <h3>Trending papers</h3>
      <p>
        Surface papers with a sudden spike in citations or social attention over the last 7–30 days. Good for catching viral preprints before they appear in your regular feed.
      </p>

      <h2>Managing Decks</h2>
      <p>
        Your saved Decks appear in the <strong>Decks</strong> section of your profile. You can resume a partially-swiped Deck at any time — your progress is saved automatically. Delete a Deck when you&rsquo;re done with it.
      </p>

      <WikiPagination slug="creating-a-deck" />
    </article>
  );
}
