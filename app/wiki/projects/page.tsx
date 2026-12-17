import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Collections",
  description: "Organise saved papers into collections by topic, experiment, or chapter.",
};

export default function ProjectsPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Collections</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Collections are your permanent paper collections. Think of each collection as a folder for a specific research thread — a paper you&rsquo;re writing, an experiment, a literature review, or a reading group.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_new.jpg"
          alt="PaperSwipe My Collections page with a collection list and New Collection button"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>Creating a collection</h2>
      <ol>
        <li>Go to <strong>Collections</strong> in the main navigation.</li>
        <li>Click <strong>+ New Collection</strong>.</li>
        <li>Give it a name and an optional description.</li>
        <li>Choose a visibility: <strong>Private</strong> (only you) or <strong>Public</strong> (shareable link).</li>
      </ol>

      <h2>Adding papers to a collection</h2>
      <p>There are several ways to add a paper:</p>
      <ul>
        <li>From the <strong>Review queue</strong>: open a paper and click <em>Collection</em>.</li>
        <li>From any paper card: tap the <strong>+</strong> icon and select a collection.</li>
        <li>From within the collection: click <strong>Add papers</strong> and search by title, DOI, or arXiv ID.</li>
        <li>By <strong>importing from Zotero</strong> (Pro): pull in an entire Zotero collection at once.</li>
        <li>By <strong>uploading a PDF</strong> (Pro): upload a paper file directly — useful for papers not yet indexed or behind paywalls.</li>
      </ul>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_existing.jpg"
          alt="PaperSwipe collection detail showing Papers, Notes, Graph, and Agent tabs with an inline PDF reader"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <h2>Inside a collection</h2>
      <p>Each collection has four tabs:</p>
      <ul>
        <li>
          <strong>Papers</strong> — the full paper list. Sort by least read, date added, citation count, or title. Use the <strong>Filter</strong> button to narrow by tag or reading status. Toggle <strong>Show PDF</strong> to open the inline reader alongside the list.
        </li>
        <li>
          <strong>Notes</strong> — a Markdown editor for collection-level notes, summaries, and questions. Supports bold, italic, inline code, headings, and lists.
        </li>
        <li>
          <strong>Graph</strong> — an interactive citation graph (Pro). See <a href="/wiki/citation-graph" className="text-teal-600 dark:text-teal-400">Citation Graph</a>.
        </li>
        <li>
          <strong>Agent</strong> — an AI research assistant that reads your papers and answers questions (Ultra). See <a href="/wiki/agent" className="text-teal-600 dark:text-teal-400">Agent</a>.
        </li>
      </ul>

      <h2>Collection notes</h2>
      <p>
        The Notes tab has a full Markdown editor with a formatting toolbar. Use it for running summaries, open questions, and connections between papers. Notes are separate from per-paper annotations.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_notes.jpg"
          alt="PaperSwipe collection Notes tab showing a Markdown note with formatting shortcuts"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <h2>Organising papers within a collection</h2>
      <p>
        Use <strong>tags</strong> to group papers into sub-themes within a single collection — for example tagging papers as <code>methods</code>, <code>baselines</code>, or <code>related work</code>. The <em>Least read</em> sort surfaces the papers you haven&rsquo;t opened yet first.
      </p>

      <h2>Free vs. Pro limits</h2>
      <ul>
        <li><strong>Free:</strong> 2 collections</li>
        <li><strong>Pro:</strong> unlimited collections</li>
      </ul>

      <WikiPagination slug="projects" />
    </article>
  );
}
