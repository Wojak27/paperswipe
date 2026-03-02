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
        PaperSwipe searches across 474 million papers from thousands of journals, conferences, and preprint servers via the OpenAlex database. Here&rsquo;s how to get precise results.
      </p>

      <h2>Basic search</h2>
      <p>
        Type any combination of words into the search bar. PaperSwipe matches against titles, abstracts, and keywords. Results are ranked by relevance and recency.
      </p>

      <h2>Phrase search</h2>
      <p>
        Wrap phrases in double quotes to search for an exact sequence of words:
      </p>
      <pre><code>&quot;attention is all you need&quot;</code></pre>
      <pre><code>&quot;graph neural network&quot; AND drug discovery</code></pre>

      <h2>Boolean operators</h2>
      <table>
        <thead>
          <tr><th>Operator</th><th>Example</th><th>Meaning</th></tr>
        </thead>
        <tbody>
          <tr><td><code>AND</code></td><td><code>CRISPR AND off-target</code></td><td>Both terms must appear</td></tr>
          <tr><td><code>OR</code></td><td><code>transformer OR attention mechanism</code></td><td>Either term</td></tr>
          <tr><td><code>NOT</code></td><td><code>LLM NOT GPT</code></td><td>Exclude the second term</td></tr>
        </tbody>
      </table>

      <h2>Searching by author</h2>
      <p>
        Use the <strong>Author</strong> filter or prefix your query with <code>author:</code>:
      </p>
      <pre><code>author:&quot;Yann LeCun&quot;</code></pre>
      <p>
        For common names, adding an institution helps narrow results: <code>author:&quot;Wei Wang&quot; AND Stanford</code>.
      </p>

      <h2>arXiv category codes</h2>
      <p>
        Filter results to a specific arXiv category using the <strong>Category</strong> filter, or include it in your query:
      </p>
      <pre><code>category:cs.CV AND object detection</code></pre>
      <p>Common codes: <code>cs.AI</code>, <code>cs.LG</code>, <code>cs.CV</code>, <code>cs.CL</code>, <code>math.CO</code>, <code>q-bio.GN</code>, <code>physics.optics</code>.</p>

      <h2>Filtering by date and venue</h2>
      <p>
        Use the date range picker to limit results to a specific period (e.g., last 6 months). Use the venue filter to restrict to a specific journal or conference.
      </p>

      <h2>Searching within a Deck or project</h2>
      <p>
        The search bar inside a project searches only the papers in that project. Use the top-level search bar to search the full 474M paper database.
      </p>

      <WikiPagination slug="search" />
    </article>
  );
}
