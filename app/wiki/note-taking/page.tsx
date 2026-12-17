import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Notes & Paper References",
  description: "Write Markdown notes for any collection, reference papers inline, and build a personal knowledge base.",
};

export default function NoteTakingPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Notes & Paper References</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Every collection has a Notes tab where you can write free-form Markdown notes, reference papers by name, and build a structured knowledge base alongside your reading.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_notes_new.jpg"
          alt="PaperSwipe Notes tab showing a new empty note with the Markdown toolbar and paper reference placeholder"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>Creating a note</h2>
      <p>
        Open any collection and click the <strong>Notes</strong> tab. Click <strong>New Note</strong> to create a note — each note gets a name you can edit. Notes are scoped to the collection, so you can have separate notes for different themes, experiments, or writing stages within the same collection.
      </p>

      <h2>Markdown toolbar</h2>
      <p>
        The editor toolbar gives you one-click access to the most common formatting:
      </p>
      <ul>
        <li><strong>B / I / S</strong> — Bold, italic, strikethrough</li>
        <li><strong>Code</strong> — Inline code span</li>
        <li><strong>Link</strong> — Insert a hyperlink</li>
        <li><strong>H1 / H2 / H3</strong> — Headings</li>
        <li><strong>Bullet list / Numbered list / Task list</strong> — Three list styles</li>
        <li><strong>Divider</strong> — Horizontal rule to separate sections</li>
      </ul>
      <p>
        You can also write raw Markdown directly — the editor supports the full Markdown syntax including code blocks, blockquotes, and LaTeX math (<code>$...$</code> for inline, <code>$$...$$</code> for block equations).
      </p>

      <h2>Referencing papers</h2>
      <p>
        Type <code>[[</code> anywhere in a note to open the paper picker. Start typing a title or author name and select a paper from the dropdown — it inserts a wiki-style link that renders as a clickable reference in view mode.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_notes_paperreferences.jpg"
          alt="PaperSwipe Notes tab in view mode showing paper references rendered as clickable blue links"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <p>
        Paper references look like <code>[[Paper Title [OpenAlexID]]]</code> in the raw Markdown and render as a styled blue link in view mode. Clicking a reference opens the paper&rsquo;s detail panel so you can jump straight from your notes to the source.
      </p>

      <h2>Edit and view modes</h2>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_notes_editing.jpg"
          alt="PaperSwipe Notes tab in edit mode showing the full Markdown toolbar and formatting reference panel"
          width={1640}
          height={990}
          className="w-full h-auto"
        />
      </figure>

      <p>
        Notes switch between <strong>Edit</strong> and <strong>View</strong> mode. In edit mode the toolbar and raw Markdown are shown. In view mode the note renders with full formatting — headings, lists, code blocks, math, and clickable paper references. The character count and last-updated timestamp are shown below the note in view mode.
      </p>

      <h2>Tips for using notes effectively</h2>
      <ul>
        <li>
          <strong>Literature summary</strong> — Use a single note as a running summary for a collection. Reference each key paper inline and add a sentence on its contribution.
        </li>
        <li>
          <strong>Related work draft</strong> — Write your related work section directly in a note while your papers are open. Use the Agent tab to generate an initial draft, save it as a note, then edit it yourself.
        </li>
        <li>
          <strong>Open questions</strong> — Keep a &ldquo;Questions&rdquo; note with bullet points for gaps, contradictions, and things to follow up on across the collection.
        </li>
        <li>
          <strong>Per-paper notes</strong> — Each paper also has its own notes panel in the PDF viewer. Use those for paper-specific observations and use collection notes for cross-paper synthesis.
        </li>
      </ul>

      <WikiPagination slug="note-taking" />
    </article>
  );
}
