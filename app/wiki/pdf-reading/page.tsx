import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "PDF Reading & Annotations",
  description: "Read inline PDFs, highlight text, draw on figures, and take notes.",
};

export default function PdfReadingPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">PDF Reading & Annotations</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        PaperSwipe loads PDFs inline — no downloads, no switching apps. Everything you add is saved automatically and synced across your devices.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_existing.jpg"
          alt="PaperSwipe inline PDF reader showing highlighted text and the annotation toolbar"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>Opening a PDF</h2>
      <p>
        Click any paper in your Review queue or a collection to open the inline PDF viewer. Use the toolbar at the top to switch between tools:
      </p>
      <ul>
        <li><strong>Select</strong> — select text to trigger the highlight toolbar.</li>
        <li><strong>Area</strong> — draw a selection rectangle around figures or equations.</li>
        <li><strong>Draw</strong> — freehand annotation with a pen tool.</li>
      </ul>
      <p>
        PaperSwipe tries to find an open-access PDF automatically. If none is available, you can upload your own copy (Pro).
      </p>

      <h2>Text highlights</h2>
      <p>
        Select any text in the PDF using the <strong>Select</strong> tool to trigger the annotation toolbar. Choose a highlight colour and optionally add a note. All highlights are indexed and searchable across your collections.
      </p>

      <h2>Drawing annotations</h2>
      <p>
        Switch to <strong>Draw mode</strong> to annotate figures, mark up equations, or circle important elements. Drawing annotations are saved as overlays on the specific page.
      </p>

      <h2>Markdown notes</h2>
      <p>
        Each paper has a side-panel notes area that supports full Markdown: headings, bullet lists, bold/italic, code blocks, and LaTeX math (<code>$...$</code> for inline, <code>$$...$$</code> for block equations). Notes are separate from inline highlights and are a good place for summaries, questions, and connections to other papers.
      </p>

      <h2>Uploading your own PDF</h2>
      <p>
        If a paper isn&rsquo;t available open-access, Pro users can upload a PDF directly from the paper&rsquo;s detail view. Uploaded PDFs are linked to the paper&rsquo;s metadata record — citations, annotations, and progress tracking all work the same way.
      </p>

      <h2>Dark mode</h2>
      <p>
        The PDF viewer automatically inverts colours in dark mode, turning white pages dark to reduce eye strain during long reading sessions.
      </p>

      <h2>Keyboard shortcuts in the PDF viewer</h2>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><code>↑ / ↓</code></td><td>Scroll page</td></tr>
          <tr><td><code>Page Up / Down</code></td><td>Jump a full page</td></tr>
          <tr><td><code>+ / -</code></td><td>Zoom in / out</td></tr>
          <tr><td><code>Ctrl+F</code></td><td>Search within PDF</td></tr>
          <tr><td><code>H</code></td><td>Toggle highlight mode</td></tr>
          <tr><td><code>D</code></td><td>Toggle draw mode</td></tr>
        </tbody>
      </table>

      <WikiPagination slug="pdf-reading" />
    </article>
  );
}
