import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "AI Research Agent",
  description: "Use the AI assistant to synthesise findings, compare methods, and draft notes.",
};

export default function AgentPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="not-prose text-3xl font-bold mb-2 flex items-center gap-3">
        AI Research Agent
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">Beta</span>
      </h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The Agent is an AI research assistant built into every collection. It reads your papers and the PDF you currently have open, so you can ask questions, get summaries, and draft notes — all in context.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_agent.jpg"
          alt="PaperSwipe Agent tab showing an AI-generated summary with page references alongside the inline PDF reader"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>Chat from your reading desk</h2>
      <p>
        All signed-in readers can use the research agent on the welcome screen.
        Ask it to search OpenAlex for papers or help plan a literature review.
        The initial conversation is temporary. Select a collection before asking
        to include its paper metadata and abstract excerpts, save conversations,
        or draft a note for your approval.
      </p>
      <h2>Opening the Agent in the PDF reader</h2>
      <p>
        Inside any collection, click the <strong>Agent</strong> tab. The in-collection Agent tab requires Ultra.
      </p>

      <h2>What the Agent knows</h2>
      <p>
        The Agent has access to two sources of context:
      </p>
      <ul>
        <li>
          <strong>Collection papers</strong> — titles, authors, abstracts, and topics for every paper in the current collection.
        </li>
        <li>
          <strong>Open PDF text</strong> — when you have a PDF open in the reader, the Agent can read its full extracted text and reference specific pages.
        </li>
      </ul>

      <h2>Page references</h2>
      <p>
        When the Agent cites something from the open PDF, it inserts clickable page links inline (e.g. <em>Page 12</em>). Clicking a page link scrolls the PDF viewer directly to that page, so you can verify the source without losing your place in the conversation.
      </p>

      <h2>Things to ask</h2>
      <ul>
        <li>
          <strong>Summarise a paper</strong> — &ldquo;Summarise the methods section of the open paper&rdquo; or &ldquo;What are the key contributions of [paper title]?&rdquo;
        </li>
        <li>
          <strong>Compare papers</strong> — &ldquo;How do the methods in these papers differ?&rdquo; or &ldquo;Which paper has the strongest empirical results?&rdquo;
        </li>
        <li>
          <strong>Find gaps</strong> — &ldquo;What limitations do the papers in this collection share?&rdquo; or &ldquo;What open questions do these papers identify?&rdquo;
        </li>
        <li>
          <strong>Draft a note</strong> — &ldquo;Write a one-paragraph summary of this collection&rsquo;s papers for a related work section.&rdquo; The Agent will propose saving it as a collection note.
        </li>
        <li>
          <strong>Explain a concept</strong> — &ldquo;Explain Mahalanobis distance as used on page 3 of the open paper.&rdquo;
        </li>
      </ul>

      <h2>Saving Agent responses as notes</h2>
      <p>
        When the Agent produces a response suitable for saving — such as a literature summary or a structured outline — it will offer to save it as a <strong>Collection Note</strong>. Click <strong>Save</strong> to add it to your collection&rsquo;s Notes tab, or <strong>Dismiss</strong> to continue without saving.
      </p>

      <h2>Conversation sessions</h2>
      <p>
        Each conversation is saved as a session. Use the dropdown in the Agent header to switch between past conversations or start a new one. When a conversation grows long, click <strong>Summarize</strong> (shown when context usage exceeds 70%) to compress the history and continue without losing key points.
      </p>

      <WikiPagination slug="agent" />
    </article>
  );
}
