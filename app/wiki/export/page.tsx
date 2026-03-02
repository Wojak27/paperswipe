import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Zotero & BibTeX Export",
  description: "Export your projects to Zotero or BibTeX for manuscript writing.",
};

export default function ExportPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Zotero & BibTeX Export</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        When you&rsquo;re ready to write, PaperSwipe can send your papers directly to Zotero or produce a BibTeX file ready to paste into your LaTeX document.
      </p>

      <h2>BibTeX export</h2>
      <p>
        Available on all plans. From any project, click <strong>Export → BibTeX</strong>. A <code>.bib</code> file is downloaded containing all papers in the project. Each entry includes title, authors, year, venue, DOI, and arXiv ID where available.
      </p>
      <p>
        The BibTeX file is compatible with LaTeX, Overleaf, and any reference manager that supports the format (Zotero, Mendeley, JabRef, etc.).
      </p>

      <h2>Zotero export (Pro)</h2>
      <ol>
        <li>Go to your <strong>Profile settings → Integrations</strong> and connect your Zotero account via OAuth.</li>
        <li>In any project, click <strong>Export → Send to Zotero</strong>.</li>
        <li>Choose the Zotero library and collection to export to.</li>
        <li>Click <strong>Export</strong>. Papers are sent immediately to your Zotero library.</li>
      </ol>
      <p>
        Subsequent exports from the same project will update existing Zotero items rather than creating duplicates, based on DOI or arXiv ID matching.
      </p>

      <h2>Zotero import (Pro)</h2>
      <p>
        You can also pull papers <em>from</em> Zotero into PaperSwipe:
      </p>
      <ol>
        <li>Connect your Zotero account as above.</li>
        <li>In a project, click <strong>Add papers → Import from Zotero</strong>.</li>
        <li>Select a Zotero collection. PaperSwipe matches items by DOI/arXiv ID and imports the metadata.</li>
      </ol>

      <h2>Field mapping</h2>
      <table>
        <thead>
          <tr>
            <th>PaperSwipe field</th>
            <th>BibTeX field</th>
            <th>Zotero field</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Title</td><td><code>title</code></td><td>Title</td></tr>
          <tr><td>Authors</td><td><code>author</code></td><td>Author</td></tr>
          <tr><td>Year</td><td><code>year</code></td><td>Year</td></tr>
          <tr><td>Venue</td><td><code>journal</code> / <code>booktitle</code></td><td>Publication</td></tr>
          <tr><td>DOI</td><td><code>doi</code></td><td>DOI</td></tr>
          <tr><td>arXiv ID</td><td><code>eprint</code></td><td>arXiv</td></tr>
          <tr><td>Abstract</td><td><code>abstract</code></td><td>Abstract</td></tr>
        </tbody>
      </table>

      <WikiPagination slug="export" />
    </article>
  );
}
