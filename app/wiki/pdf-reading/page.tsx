import type { Metadata } from "next";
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

      <h2>Opening a PDF</h2>
      <p>
        Click any paper title in your Review queue or a project to open the inline PDF viewer. PaperSwipe tries to find an open-access PDF automatically. If none is available, you can upload your own copy (Pro).
      </p>

      <h2>Text highlights</h2>
      <p>
        Select any text in the PDF to trigger the annotation toolbar. Choose a highlight colour and optionally add a note. All highlights are indexed and searchable across your projects.
      </p>

      <h2>Drawing annotations</h2>
      <p>
        Switch to <strong>Draw mode</strong> to annotate figures, mark up equations, or circle important elements. Use the pen, arrow, or shape tools. Drawing annotations are saved as image overlays on the specific page.
      </p>

      <h2>Markdown notes</h2>
      <p>
        Each paper has a side-panel notes area that supports full Markdown: headings, bullet lists, bold/italic, code blocks, and LaTeX math (<code>$...$</code> for inline, <code>$$...$$</code> for block equations). Notes are separate from inline highlights and are a good place for summaries, questions, and connections to other papers.
      </p>

      <h2>Uploading your own PDF</h2>
      <p>
        If a paper isn&rsquo;t available open-access, Pro users can upload a PDF directly. Uploaded PDFs are linked to the paper&rsquo;s metadata record — citations, annotation, and progress tracking all work the same way.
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
