import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Zotero & BibTeX Export",
  description: "Export your collections to BibTeX or RIS for use in Zotero, Mendeley, Overleaf, and LaTeX.",
};

export default function ExportPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Zotero & BibTeX Export</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        When you&rsquo;re ready to write, PaperSwipe can export your collection papers as a BibTeX or RIS file — ready to import into Zotero, Mendeley, JabRef, Overleaf, or any LaTeX workflow.
      </p>

      <h2>Exporting a collection</h2>
      <p>
        From any collection, click <strong>Export</strong> and choose a format:
      </p>
      <ul>
        <li><strong>BibTeX (.bib)</strong> — compatible with LaTeX, Overleaf, Zotero, Mendeley, and JabRef.</li>
        <li><strong>RIS (.ris)</strong> — compatible with Zotero, Mendeley, EndNote, and most reference managers.</li>
      </ul>
      <p>
        The file downloads immediately and contains all papers currently in the collection.
      </p>

      <h2>Importing into Zotero</h2>
      <p>
        In Zotero, go to <strong>File → Import</strong>, select the downloaded <code>.bib</code> or <code>.ris</code> file, and choose the target library or collection. Zotero will deduplicate on DOI automatically.
      </p>

      <h2>Importing papers from Zotero into PaperSwipe</h2>
      <p>
        You can also go the other way: export a collection from Zotero as a BibTeX file, then use <strong>Add papers → Import from BibTeX</strong> inside a PaperSwipe collection to pull those papers in.
      </p>

      <h2>What&rsquo;s included in each export</h2>
      <table>
        <thead>
          <tr>
            <th>Field</th>
            <th>BibTeX key</th>
            <th>RIS tag</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Title</td><td><code>title</code></td><td><code>TI</code></td></tr>
          <tr><td>Authors</td><td><code>author</code></td><td><code>AU</code></td></tr>
          <tr><td>Year</td><td><code>year</code></td><td><code>PY</code></td></tr>
          <tr><td>Venue</td><td><code>journal</code> / <code>booktitle</code></td><td><code>JO</code></td></tr>
          <tr><td>DOI</td><td><code>doi</code></td><td><code>DO</code></td></tr>
          <tr><td>Abstract</td><td><code>abstract</code></td><td><code>AB</code></td></tr>
        </tbody>
      </table>

      <WikiPagination slug="export" />
    </article>
  );
}
