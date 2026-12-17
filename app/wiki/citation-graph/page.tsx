import type { Metadata } from "next";
import Image from "next/image";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Citation Graph",
  description: "Explore connections between papers and discover related work.",
};

export default function CitationGraphPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="not-prose text-3xl font-bold mb-2 flex items-center gap-3">
        Citation Graph
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">Beta</span>
      </h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        The Citation Graph visualises how papers in your collection are connected — who cites whom, which papers share references, and where the influential hubs are.
      </p>

      <figure className="not-prose my-8 rounded-xl overflow-hidden border border-border shadow-sm">
        <Image
          src="/tut_images/projects_graph.jpg"
          alt="PaperSwipe citation graph showing coloured nodes and citation edges, with a paper details panel on the left"
          width={1640}
          height={990}
          className="w-full h-auto"
          priority
        />
      </figure>

      <h2>Trace a citation over time</h2>
      <p>
        Open <strong>Timeline</strong> in the collection header. Papers appear in publication
        order, with undated papers last. Each arrow points to the work being cited.
        Select two papers to see the shortest known citation chain, the papers along
        it, shared references and works citing both papers.
      </p>
      <p>
        If a chain changes direction, the comparison labels each step. Turn off
        <strong> Include outside papers</strong> to stay within the collection.
        Results depend on recorded references and may miss connections.
      </p>

      <h2>Opening the graph</h2>
      <p>
        Inside any collection, click the <strong>Graph</strong> tab (Pro feature). The graph loads with each paper as a node and citation relationships as edges. Use the <strong>Export</strong> button to download the graph data.
      </p>

      <h2>Reading the graph</h2>
      <ul>
        <li><strong>Node size</strong> — larger nodes have more citations from other papers in the graph.</li>
        <li><strong>Edge direction</strong> — lines connect citing and cited papers.</li>
        <li>
          <strong>Node colour</strong> — reflects your interaction with each paper:
          <ul>
            <li>Green — liked / saved</li>
            <li>Red — disliked / skipped</li>
            <li>Blue — unseen (in your collection but not yet swiped)</li>
            <li>Orange — bookmarked</li>
            <li>Grey — connecting reference (cites a paper in your collection but isn&rsquo;t in your collection itself)</li>
          </ul>
        </li>
        <li><strong>Clusters</strong> — papers that cite each other heavily tend to cluster together, revealing sub-themes in your collection.</li>
      </ul>

      <h2>Interacting with the graph</h2>
      <ul>
        <li><strong>Click a node</strong> to open the paper details panel on the left, showing the title, authors, abstract, and topics.</li>
        <li><strong>Drag nodes</strong> to rearrange the layout.</li>
        <li><strong>Scroll / pinch</strong> to zoom in and out.</li>
      </ul>

      <h2>Discovering papers outside your collection</h2>
      <p>
        Grey <em>connecting reference</em> nodes represent papers that appear in the citation network but aren&rsquo;t in your collection yet. Click one to see its details, then add it to your collection if it looks relevant.
      </p>

      <WikiPagination slug="citation-graph" />
    </article>
  );
}
