import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Public Reading Lists",
  description: "Curate and share reading lists with your lab, class, or community.",
};

export default function ReadingListsPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Public Reading Lists</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Any project can be made public and shared as a reading list — a curated, browsable collection that anyone can view without signing in.
      </p>

      <h2>Making a project public</h2>
      <ol>
        <li>Open the project settings (gear icon).</li>
        <li>Toggle <strong>Public visibility</strong> on.</li>
        <li>Copy the shareable link that appears.</li>
      </ol>
      <p>
        Public projects are visible to anyone with the link. They are not indexed by PaperSwipe&rsquo;s search, so the link is effectively unlisted until you share it.
      </p>

      <h2>What visitors can see</h2>
      <p>
        Visitors to a public reading list can see the paper list, titles, abstracts, authors, and any project-level notes you&rsquo;ve written. They <strong>cannot</strong> see your personal annotations, highlights, or reading progress.
      </p>

      <h2>Use cases</h2>
      <ul>
        <li>
          <strong>Reading groups</strong> — share a list of papers for your lab&rsquo;s weekly journal club. Members can open each paper directly from the list.
        </li>
        <li>
          <strong>Course syllabi</strong> — create a reading list for a PhD seminar or workshop and share it with students.
        </li>
        <li>
          <strong>Conference prep</strong> — compile the most relevant papers from a conference and share with colleagues before attending.
        </li>
        <li>
          <strong>Open bibliography</strong> — attach a reading list to a blog post or preprint to let readers explore the background literature.
        </li>
      </ul>

      <h2>Updating a public list</h2>
      <p>
        Changes to a public project (adding papers, reordering, updating notes) are reflected immediately for anyone viewing the shared link. You can make a project private again at any time from the project settings.
      </p>

      <WikiPagination slug="reading-lists" />
    </article>
  );
}
