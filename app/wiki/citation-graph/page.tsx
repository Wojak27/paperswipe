import type { Metadata } from "next";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Citation Graph",
  description: "Explore connections between papers and discover related work.",
};

export default function CitationGraphPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Citation Graph</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The Citation Graph visualises how papers in your project are connected — who cites whom, which papers share references, and where the influential hubs are.
      </p>

      <h2>Opening the graph</h2>
      <p>
        Inside any project, click the <strong>Graph</strong> tab (Pro feature). The graph loads with each paper as a node and citation relationships as edges.
      </p>

      <h2>Reading the graph</h2>
      <ul>
        <li><strong>Node size</strong> — larger nodes have more citations from other papers in the graph.</li>
        <li><strong>Edge direction</strong> — arrows point from the citing paper to the cited paper.</li>
        <li><strong>Node colour</strong> — reflects your reading progress: grey (unread), yellow (in progress), green (completed).</li>
        <li><strong>Clusters</strong> — papers that cite each other heavily tend to cluster together, revealing sub-themes in your project.</li>
      </ul>

      <h2>Interacting with the graph</h2>
      <ul>
        <li><strong>Click a node</strong> to open the paper details panel on the right.</li>
        <li><strong>Drag nodes</strong> to rearrange the layout.</li>
        <li><strong>Scroll / pinch</strong> to zoom in and out.</li>
        <li><strong>Right-click a node</strong> to add the paper to a project, open its PDF, or find similar papers.</li>
      </ul>

      <h2>Discovering papers outside your project</h2>
      <p>
        When you click a node, the details panel shows not just the paper itself but also its most-cited references and the papers that cite it most — even if those papers aren&rsquo;t in your project yet. Click <strong>Add to project</strong> on any of these to pull them in.
      </p>

      <h2>Filtering the graph</h2>
      <p>
        Use the filter panel to show only papers published within a date range, from a specific venue, or matching a keyword. This helps focus the graph when a project grows large.
      </p>

      <WikiPagination slug="citation-graph" />
    </article>
  );
}
