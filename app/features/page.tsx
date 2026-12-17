import Link from "next/link";

export const metadata = { title: "Features and roadmap" };

const features = [
  {
    title: "Inline PDF reading",
    desc: "Open full PDFs inside the app. No downloads, no file transfers.",
  },
  {
    title: "PDF upload",
    desc: "Upload papers you already have. Read and annotate them alongside discovered papers.",
  },
  {
    title: "Zotero import & export",
    desc: "Pull your existing Zotero library in. Push papers back out when you're done.",
  },
  {
    title: "BibTeX export",
    desc: "Export any collection to BibTeX in one click. Ready to paste into your manuscript.",
  },
  {
    title: "Citation graph",
    desc: "Visualise connections between papers. Find related work you didn't know existed.",
  },
  {
    title: "Highlights & annotations",
    desc: "Highlight text, draw on figures, take Markdown notes — synced across devices.",
  },
  {
    title: "Collections",
    desc: "Organise saved papers into collections by topic, chapter, or experiment.",
  },
  {
    title: "Public reading lists",
    desc: "Curate a reading list and share it publicly — with your lab, your class, or the world.",
  },
  {
    title: "Cross-device sync",
    desc: "Swipe on your phone, read on your laptop, annotate on your iPad. Always in sync.",
  },
  {
    title: "Reading progress tracker",
    desc: "Visual progress bars show how far you've read each paper. Pick up exactly where you left off, on any device.",
  },
];

export default function Features() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <h1 className="font-serif text-5xl">Inside PaperSwipe</h1>
      <p className="my-6">See <Link href="/pricing" className="underline">pricing</Link> for plan limits or read the <Link className="underline" href="/wiki">user guide</Link>.</p>
      <dl>
        {features.map(({ title, desc }) => (
          <div className="grid gap-2 border-t py-5 sm:grid-cols-3" key={title}>
            <dt className="font-semibold">{title}</dt>
            <dd className="text-muted-foreground sm:col-span-2">{desc}</dd>
          </div>
        ))}
      </dl>
      <h2 id="roadmap" className="mb-6 mt-16 scroll-mt-28 font-serif text-4xl">Roadmap</h2>
      <p>We’re working on saving papers from journal sites with a browser extension, extracting data from tables and figures with Copilot, and exploring larger citation networks.</p>
      <a className="mt-5 inline-block underline" href="https://discord.gg/bCz5aFwP2z">Discuss the roadmap on Discord ↗</a>
    </div>
  );
}
