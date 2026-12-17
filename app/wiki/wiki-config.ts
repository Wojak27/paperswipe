export interface WikiPage {
  slug: string;
  title: string;
  description: string;
  badge?: string;
}

export const wikiPages: WikiPage[] = [
  {
    slug: "getting-started",
    title: "Getting Started",
    description: "Create an account, set up your topics, and make your first swipe.",
  },
  {
    slug: "creating-a-deck",
    title: "Creating a Deck",
    description: "Build a focused stack of papers from conferences, authors, or search queries.",
  },
  {
    slug: "browsing-papers",
    title: "Browsing & Saving Papers",
    description: "Swipe through abstracts and save papers to your review queue.",
  },
  {
    slug: "review-queue",
    title: "The 24-Hour Review Queue",
    description: "Understand how the review queue keeps your reading list from going stale.",
  },
  {
    slug: "projects",
    title: "Collections",
    description: "Organise saved papers into collections by topic, experiment, or chapter.",
  },
  {
    slug: "pdf-reading",
    title: "PDF Reading & Annotations",
    description: "Read inline PDFs, highlight text, draw on figures, and take notes.",
  },
  {
    slug: "note-taking",
    title: "Notes & Paper References",
    description: "Write Markdown notes for any collection, reference papers inline, and build a personal knowledge base.",
  },
  {
    slug: "progress-tracking",
    title: "Reading Progress Tracker",
    description: "Track how far you've read each paper across all your collections.",
  },
  {
    slug: "citation-graph",
    title: "Citation Graph",
    description: "Explore connections between papers and discover related work.",
    badge: "Beta",
  },
  {
    slug: "agent",
    title: "AI Research Agent",
    description: "Use the AI assistant to synthesise findings, compare methods, and draft notes.",
    badge: "Beta",
  },
  {
    slug: "reading-lists",
    title: "Public Reading Lists",
    description: "Curate and share reading lists with your lab, class, or community.",
  },
  {
    slug: "export",
    title: "Zotero & BibTeX Export",
    description: "Export your collections to Zotero or BibTeX for manuscript writing.",
  },
  {
    slug: "search",
    title: "Search Tips",
    description: "Get the most out of PaperSwipe's search across 474 million papers.",
  },
];

export function getAdjacentPages(slug: string) {
  const index = wikiPages.findIndex((p) => p.slug === slug);
  return {
    prev: index > 0 ? wikiPages[index - 1] : null,
    next: index < wikiPages.length - 1 ? wikiPages[index + 1] : null,
  };
}
