import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Projects",
  description: "Organise saved papers into projects by topic, experiment, or chapter.",
};

export default function ProjectsPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Projects</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Projects are your permanent paper collections. Think of each project as a folder for a specific research thread — a paper you&rsquo;re writing, an experiment, a literature review, or a reading group.
      </p>

      <h2>Creating a project</h2>
      <ol>
        <li>Go to <strong>Projects</strong> in the main navigation.</li>
        <li>Click <strong>New project</strong>.</li>
        <li>Give it a name and an optional description.</li>
        <li>Choose a visibility: <strong>Private</strong> (only you) or <strong>Public</strong> (shareable link).</li>
      </ol>

      <h2>Adding papers to a project</h2>
      <p>There are several ways to add a paper:</p>
      <ul>
        <li>From the <strong>Review queue</strong>: open a paper and click <em>Save to project</em>.</li>
        <li>From any paper card: tap the <strong>+</strong> icon and select a project.</li>
        <li>From within the project: click <strong>Add papers</strong> and search by title, DOI, or arXiv ID.</li>
        <li>By <strong>importing from Zotero</strong> (Pro): pull in an entire Zotero collection at once.</li>
        <li>By <strong>uploading a PDF</strong> (Pro): upload a paper file directly — useful for papers not yet indexed or behind paywalls.</li>
      </ul>

      <h2>Organising papers within a project</h2>
      <p>
        Inside a project, papers can be sorted by date added, publication date, title, or reading progress. Use <strong>tags</strong> to group papers into sub-themes within a single project — for example, tagging papers as <code>methods</code>, <code>baselines</code>, or <code>related work</code>.
      </p>

      <h2>Project notes</h2>
      <p>
        Each project has a top-level notes area (Markdown supported) where you can keep running summaries, questions, and ideas. Notes are separate from per-paper annotations.
      </p>

      <h2>Free vs. Pro limits</h2>
      <ul>
        <li><strong>Free:</strong> 2 projects</li>
        <li><strong>Pro:</strong> unlimited projects</li>
      </ul>

      <WikiPagination slug="projects" />
    </article>
  );
}
