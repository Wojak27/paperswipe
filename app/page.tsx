"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect } from "react";
import {
  CheckCircle,
  X,
  ChevronRight,
  Check,
  Search,
  Globe,
  BookOpen,
  Bookmark,
  Zap,
  Puzzle,
  Bot,
  Network,
} from "lucide-react";
import { trackEvent } from "@/lib/clarity";

export default function LandingPage() {
  // Scroll-reveal: observe elements and add 'revealed' class when they enter viewport
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -40px 0px" }
    );

    const elements = document.querySelectorAll(
      ".scroll-reveal, .scroll-reveal-left, .scroll-reveal-right"
    );
    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 text-foreground">
      {/* ── Section 1: Hero ── */}
      <section className="relative overflow-hidden pt-6 sm:pt-10 pb-12 sm:pb-16">
        {/* Background glow blobs */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[600px] w-[800px] rounded-full bg-teal-600/8 blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-emerald-600/6 blur-[100px]" />
        </div>

        <div className="mx-auto max-w-6xl px-4">
          {/* Headline */}
          <div className="text-center mb-8 sm:mb-12">
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-tight mb-4 sm:mb-6">
              From daily paper flood to{" "}
              <span className="bg-gradient-to-r from-teal-500 to-emerald-500 bg-clip-text text-transparent">
                focused reading list
              </span>{" "}
              in minutes.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
              A structured daily process for finding, filtering and
              reading papers &mdash; in minutes, not hours. Covers 474
              million papers from thousands of journals, preprints and
              conferences.
            </p>
          </div>

          {/* Single CTA */}
          <div className="flex flex-col items-center gap-3">
            <Link
              href="/console/deck"
              onClick={() => trackEvent("hero_cta_clicked")}
              className="group inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 hover:shadow-xl hover:shadow-slate-800/25 active:scale-95 sm:hover:scale-105 transition-all"
            >
              Try it now&mdash;no account needed
              <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {/* Micro-trust bar */}
          <div className="flex items-center justify-center mt-8 text-sm text-muted-foreground">
            <span>Covers arXiv, bioRxiv, medRxiv &amp; more</span>
          </div>
        </div>
      </section>

      {/* ── Section 2: How It Works (unified 3-pass) ── */}
      <section className="py-16 sm:py-20 bg-gray-50 dark:bg-[#141210]">
        <div className="mx-auto max-w-5xl px-4">
          <div className="text-center mb-12 sm:mb-16 scroll-reveal">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              How it works
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Based on Keshav&rsquo;s{" "}
              <a
                href="https://dl.acm.org/doi/10.1145/1273445.1273458"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-foreground transition-colors"
              >
                three-pass method
              </a>
              &mdash;the way researchers already read papers.
            </p>
          </div>

          {/* Step 0 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mb-16 sm:mb-20">
            <div className="scroll-reveal-left">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-violet-500/10 flex items-center justify-center text-sm font-bold text-violet-500">
                  0
                </div>
                <h3 className="text-xl font-semibold">
                  Set up your deck
                </h3>
              </div>
              <p className="text-muted-foreground mb-5">
                PaperSwipe gives you the freedom to explore papers however
                you want &mdash; save to review or add to a project from
                anywhere. But you can also create a <strong>Deck</strong>:
                a focused stack of papers built around a specific source to
                swipe through from start to finish.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  "Conference proceedings",
                  "Author name",
                  "Search query",
                  "Journal or preprint server",
                  "Topic or category",
                  "arXiv category",
                  "Keyword combination",
                  "Trending papers",
                ].map((source) => (
                  <span
                    key={source}
                    className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium bg-violet-500/8 border border-violet-500/20 text-violet-700 dark:text-violet-300"
                  >
                    {source}
                  </span>
                ))}
              </div>
            </div>
            <div className="scroll-reveal-right">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-lg">
                <Image
                  src="/tut_images/new_deck_results.jpg"
                  alt="Deck creation screen showing search results with author and topic autocomplete"
                  width={1640}
                  height={990}
                  className="w-full h-auto"
                />
              </div>
            </div>
          </div>

          {/* Step 1 - image left, text right */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mb-16 sm:mb-20">
            <div className="order-2 md:order-1 scroll-reveal-left">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-lg">
                <Image
                  src="/tut_images/deck_abstract.jpg"
                  alt="PaperSwipe abstract card with SKIP, SAVE, and REVIEW buttons"
                  width={1640}
                  height={990}
                  className="w-full h-auto"
                />
              </div>
            </div>
            <div className="order-1 md:order-2 scroll-reveal-right">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-teal-500/10 flex items-center justify-center text-sm font-bold text-teal-500">
                  1
                </div>
                <h3 className="text-xl font-semibold">
                  First pass: Browse or search, then save for review
                </h3>
              </div>
              <p className="text-muted-foreground mb-3">
                Read each abstract. Swipe right (or tap the button) to
                save a paper for closer review &mdash; left to skip it.
                50 papers in under 10 minutes.
              </p>
              <p className="text-sm text-muted-foreground">
                Saved papers land in a 24-hour review queue. No browser
                tabs. No Zotero imports. Just a clean shortlist.
              </p>
            </div>
          </div>

          {/* Step 2 - text left, image right */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mb-16 sm:mb-20">
            <div className="scroll-reveal-left">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center text-sm font-bold text-emerald-500">
                  2
                </div>
                <h3 className="text-xl font-semibold">
                  Second pass: Skim the PDF
                </h3>
              </div>
              <p className="text-muted-foreground mb-3">
                Open the full PDF inline&mdash;no downloads, no file
                transfers. Skim the introduction and figures. Decide in
                2 minutes if this paper is worth saving to a project.
              </p>
              <p className="text-sm font-medium text-teal-600 dark:text-teal-400">
                Papers expire from Review after 24 hours. This prevents
                the &ldquo;I&rsquo;ll read it later&rdquo; backlog that
                kills every other system.
              </p>
            </div>
            <div className="scroll-reveal-right">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-lg">
                <Image
                  src="/tut_images/Review_process.jpg"
                  alt="PaperSwipe Review queue showing a saved paper with countdown timer and inline PDF viewer"
                  width={1640}
                  height={990}
                  className="w-full h-auto"
                />
              </div>
            </div>
          </div>

          {/* Step 3 - image left, text right */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div className="order-2 md:order-1 scroll-reveal-left">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-lg">
                <Image
                  src="/tut_images/projects_existing.jpg"
                  alt="PaperSwipe project view showing the Papers, Notes, Graph and Agent tabs alongside the inline PDF reader"
                  width={1640}
                  height={990}
                  className="w-full h-auto"
                />
              </div>
            </div>
            <div className="order-1 md:order-2 scroll-reveal-right">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-teal-500/10 flex items-center justify-center text-sm font-bold text-teal-500">
                  3
                </div>
                <h3 className="text-xl font-semibold">
                  Third pass: Deep dive in projects
                </h3>
              </div>
              <p className="text-muted-foreground mb-3">
                Save papers to projects for in-depth study. Highlight
                PDFs, draw on figures, take Markdown notes. Everything
                syncs across your devices.
              </p>
              <p className="text-muted-foreground">
                Share curated reading lists with your lab group, or
                export to Zotero/BibTeX for your manuscript.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Features Grid ── */}
      <section className="py-16 sm:py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            Everything in one place
          </h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            From first abstract to final citation — the full research
            workflow, without switching tools.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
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
                desc: "Export any project to BibTeX in one click. Ready to paste into your manuscript.",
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
                title: "Projects",
                desc: "Organise saved papers into projects by topic, chapter, or experiment.",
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
            ].map((feature) => (
              <div key={feature.title} className="glow-card p-6">
                <h3 className="text-sm font-semibold text-foreground mb-2">
                  {feature.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {feature.desc}
                </p>
              </div>
            ))}
          </div>
          <p className="text-center mt-8 text-sm text-muted-foreground">
            Want to learn how everything works?{" "}
            <Link
              href="/wiki/getting-started"
              className="text-teal-600 dark:text-teal-400 hover:underline font-medium"
            >
              Browse the documentation &rarr;
            </Link>
          </p>
        </div>
      </section>

      {/* ── Section 3: Why Researchers Switch ── */}
      <section className="py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            What changes when you add{" "}
            <span className="bg-gradient-to-r from-teal-500 to-emerald-500 dark:from-teal-300 dark:to-emerald-300 bg-clip-text text-transparent">
              PaperSwipe
            </span>
          </h2>
          <p className="text-muted-foreground text-center mb-12 max-w-2xl mx-auto">
            PaperSwipe handles discovery and triage. Keep the tools you
            already love for everything else.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
            {/* Left: Without PaperSwipe */}
            <div
              className="relative glow-card p-8 border-red-500/20 hover:border-red-500/30"
              style={{ boxShadow: "0 0 20px rgba(239,68,68,0.1)" }}
            >
              <h3 className="text-lg font-semibold text-gray-600 dark:text-gray-300 mb-6 text-center">
                Without PaperSwipe
              </h3>
              <div className="space-y-4">
                {[
                  {
                    icon: Search,
                    label: "50+ new papers/day across 3 preprint servers",
                  },
                  {
                    icon: Globe,
                    label: "20+ browser tabs open \u2018to read later\u2019",
                  },
                  {
                    icon: BookOpen,
                    label: "Manual copy-paste into reference manager",
                  },
                  {
                    icon: X,
                    label: "No mobile workflow for commute reading",
                  },
                  {
                    icon: Bookmark,
                    label: "Papers lost in bookmark graveyards",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/5 border border-red-500/20"
                  >
                    <item.icon className="w-5 h-5 text-red-400 flex-shrink-0" />
                    <span className="text-gray-700 dark:text-gray-200 text-sm">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: With PaperSwipe */}
            <div className="glow-card p-8">
              <h3 className="text-lg font-semibold text-gray-600 dark:text-gray-300 mb-6 text-center flex items-center justify-center gap-2">
                <Image
                  src="/icon-96.png"
                  alt="PaperSwipe"
                  width={32}
                  height={32}
                  className="rounded dark:invert"
                />
                With PaperSwipe
              </h3>
              <div className="space-y-4">
                {[
                  "Swipe through 50 abstracts in 10 minutes",
                  "24-hour review queue keeps your list fresh",
                  "Full PDFs load inline \u2014 no downloads",
                  "Organize into projects with tags and notes",
                  "Syncs across phone, tablet, and desktop",
                  "Export to Zotero or BibTeX anytime",
                ].map((feature) => (
                  <div
                    key={feature}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-teal-600/5 border border-teal-600/20"
                  >
                    <CheckCircle className="w-5 h-5 text-teal-600 dark:text-teal-400 flex-shrink-0" />
                    <span className="text-gray-700 dark:text-gray-200 text-sm">
                      {feature}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Complements Your Workflow ── */}
      <section className="py-16 sm:py-20 bg-gray-50 dark:bg-[#141210]">
        <div className="mx-auto max-w-5xl px-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div className="scroll-reveal-left">
              <div className="rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 shadow-lg">
                <Image
                  src="/paper_stack_image.jpeg"
                  alt="Stack of research papers representing a focused reading workflow"
                  width={600}
                  height={400}
                  className="w-full h-auto object-cover"
                />
              </div>
            </div>
            <div className="scroll-reveal-right">
              <h2 className="text-3xl sm:text-4xl font-bold mb-4">
                Fits right into your existing stack
              </h2>
              <p className="text-muted-foreground mb-8">
                PaperSwipe handles discovery and reading. Your other
                tools stay exactly where they are.
              </p>
              <div className="space-y-6">
                {[
                  {
                    title: "Works with or without Zotero",
                    desc: "Export to Zotero or BibTeX in one click. Use PaperSwipe alongside your reference manager, or let it become your primary research hub — your call.",
                  },
                  {
                    title: "No migration required",
                    desc: "Nothing to import. Nothing to set up. Start discovering papers today and build your library as you go.",
                  },
                  {
                    title: "Works everywhere you write",
                    desc: "BibTeX export plugs straight into LaTeX, Overleaf, or Word. Your citations are always ready when you need them.",
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <div className="w-2 h-2 rounded-full bg-teal-500 mt-2 flex-shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-foreground mb-1">
                        {item.title}
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Testimonial ── */}
      <section className="py-10 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-2xl px-4">
          <figure className="glow-card p-8 text-center scroll-reveal">
            <blockquote className="text-base sm:text-lg text-foreground leading-relaxed mb-6">
              &ldquo;With AI everywhere these days, a right tool is worth
              more than ten times the grind. PaperSwipe is such an
              ultimate all-in-one research tool, and I honestly
              can&rsquo;t imagine my workflow without it.&rdquo;
            </blockquote>
            <figcaption className="text-sm text-muted-foreground font-medium">
              Minxing
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ── Community ── */}
      <section className="py-16 bg-gray-50 dark:bg-[#141210]">
        <div className="mx-auto max-w-4xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            Join the community
          </h2>
          <p className="text-muted-foreground text-center mb-10 max-w-xl mx-auto">
            Share feedback, request features, and connect with other
            researchers.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
            <a
              href="https://discord.gg/bCz5aFwP2z"
              target="_blank"
              rel="noopener noreferrer"
              className="glow-card p-6 flex items-center gap-4 hover:no-underline"
            >
              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-indigo-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.031.055a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Discord</p>
                <p className="text-xs text-muted-foreground">Talk directly to the team and help shape what gets built</p>
              </div>
            </a>
            <a
              href="https://www.reddit.com/r/PaperSwipe/"
              target="_blank"
              rel="noopener noreferrer"
              className="glow-card p-6 flex items-center gap-4 hover:no-underline"
            >
              <div className="w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-orange-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/>
                </svg>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">r/PaperSwipe</p>
                <p className="text-xs text-muted-foreground">Help shape the product with the community</p>
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* ── What's Coming ── */}
      <section className="py-16 sm:py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 text-xs font-semibold mb-4">
              <Zap className="w-3 h-3" />
              Coming soon
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              What we&rsquo;re building next
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              PaperSwipe is growing fast. Beta members get early access
              to everything on this list.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: Puzzle,
                title: "Browser Plugin",
                desc: "Save papers from any journal or preprint website directly to your PaperSwipe projects — without leaving the page.",
                iconBg: "bg-indigo-500/10",
                iconColor: "text-indigo-500",
              },
              {
                icon: Bot,
                title: "Copilot Agent",
                desc: "Ask questions about any paper in plain English. Get AI-generated summaries, auto-created notes, and structured data extraction from tables and figures.",
                iconBg: "bg-teal-500/10",
                iconColor: "text-teal-500",
              },
              {
                icon: Network,
                title: "Advanced Graph Exploration",
                desc: "Navigate the full citation network visually. Discover research clusters, trace intellectual lineages, and surface the most influential papers in any field.",
                iconBg: "bg-emerald-500/10",
                iconColor: "text-emerald-500",
              },
            ].map((item) => (
              <div key={item.title} className="glow-card p-6 relative">
                <div className="absolute top-4 right-4 px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 text-[10px] font-semibold tracking-wide">
                  Soon
                </div>
                <div className={`w-10 h-10 rounded-lg ${item.iconBg} flex items-center justify-center mb-4`}>
                  <item.icon className={`w-5 h-5 ${item.iconColor}`} />
                </div>
                <h3 className="text-sm font-semibold text-foreground mb-2">
                  {item.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <p className="text-center text-sm text-muted-foreground mt-8">
            Want to influence the roadmap?{" "}
            <a
              href="https://discord.gg/bCz5aFwP2z"
              target="_blank"
              rel="noopener noreferrer"
              className="text-teal-600 dark:text-teal-400 hover:underline"
            >
              Join Discord
            </a>{" "}
            and tell us what you need.
          </p>
        </div>
      </section>

      {/* ── Section 4: Pricing ── */}
      <section id="pricing" className="py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-4xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            Join the beta. Lock in your price forever.
          </h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            Pro is €4.99/month during beta — locked in for life when you join now. Free forever, no card required.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Free Card */}
            <div
              className="glow-card p-8 flex flex-col"
              style={{
                borderColor: "rgba(107,114,128,0.3)",
                boxShadow: "none",
              }}
            >
              <h3 className="text-2xl font-bold mb-2">Free Forever</h3>
              <p className="text-muted-foreground text-sm mb-6">
                No credit card. No sign-up required to browse.
              </p>
              <div className="text-4xl font-bold mb-6">
                &euro;0
                <span className="text-base font-normal text-gray-500 ml-2">
                  / month
                </span>
              </div>
              <ul className="space-y-3 flex-1 mb-8">
                {[
                  "10 paper saves per day",
                  "5 bookmarks per day",
                  "2 projects",
                  "New & Relevant feeds",
                ].map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-300"
                  >
                    <Check className="w-4 h-4 text-gray-400 dark:text-gray-500 flex-shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/console/deck"
                className="block w-full text-center py-3 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-semibold hover:border-gray-400 dark:hover:border-gray-500 hover:text-gray-900 dark:hover:text-white transition-all"
              >
                Start browsing papers
              </Link>
            </div>

            {/* Beta Card (Hero) */}
            <div className="glow-card-intense p-8 flex flex-col relative overflow-hidden">
              {/* Badge */}
              <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 text-xs font-bold text-white">
                Beta Price
              </div>

              <h3 className="text-2xl font-bold mb-2">Pro</h3>
              <p className="text-muted-foreground text-sm mb-6">
                Locked in forever at this price
              </p>
              <div className="mb-6">
                <span className="text-4xl font-bold bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
                  &euro;4.99
                </span>
                <span className="text-base font-normal text-gray-500 ml-2">
                  / month
                </span>
              </div>
              <ul className="space-y-3 flex-1 mb-8">
                {[
                  "Unlimited saves & bookmarks",
                  "Unlimited notes",
                  "PDF paper upload",
                  "Zotero imports/exports",
                  "Graph exploration",
                  "Web access on all devices",
                ].map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-200"
                  >
                    <CheckCircle className="w-4 h-4 text-teal-400 flex-shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/pricing"
                className="block w-full text-center py-3 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 hover:shadow-xl hover:scale-[1.02] transition-all"
              >
                Upgrade to Pro
              </Link>
              <p className="text-xs text-muted-foreground text-center mt-3">
                After Beta: &euro;9.99/month
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 5: Footer CTA + Builder Credibility + Links ── */}
      <section className="relative py-20 bg-white dark:bg-[#0c0a09] dot-grid-pattern">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          {/* Final CTA */}
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Your next paper is waiting
            </h2>
            <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
              Browse papers right now. No account required. Sign up when
              you find something worth saving.
            </p>
            <Link
              href="/console/deck"
              onClick={() => trackEvent("footer_cta_clicked")}
              className="inline-flex items-center gap-2 px-10 py-4 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold text-lg shadow-lg shadow-slate-800/20 hover:shadow-xl hover:shadow-slate-800/25 hover:scale-105 transition-all"
            >
              Browse papers now
            </Link>
          </div>

          {/* Builder credibility */}
          <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left mb-12 max-w-lg mx-auto">
            <Image
              src="/profile-photo.jpg"
              alt="Karol Wojtulewicz"
              width={64}
              height={64}
              className="w-16 h-16 rounded-full object-cover border-2 border-gray-200 dark:border-gray-700 flex-shrink-0"
            />
            <div>
              <p className="text-sm text-foreground font-medium">
                Built by Karol Wojtulewicz
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                PhD Researcher at Link&ouml;ping University / WASP. I
                built PaperSwipe because I was tired of losing papers in
                browser tabs.
              </p>
              <Link
                href="/about"
                className="text-xs text-teal-600 dark:text-teal-400 hover:underline"
              >
                Read the full story &rarr;
              </Link>
            </div>
          </div>

          {/* Links */}
          <div className="border-t border-gray-200 dark:border-gray-800 pt-8">
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm mb-6">
              <Link
                href="/wiki/getting-started"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Documentation
              </Link>
              <Link
                href="/faq"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                FAQ
              </Link>
              <Link
                href="/privacy"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Terms of Service
              </Link>
              <Link
                href="/sitemap.xml"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Sitemap
              </Link>
              <Link
                href="/blog"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Blog
              </Link>
              <a
                href="https://discord.gg/bCz5aFwP2z"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Discord
              </a>
              <a
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Reddit
              </a>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground text-center">
              <p>&copy; {new Date().getFullYear()} PaperSwipe</p>
              <span className="hidden sm:inline">&middot;</span>
              <p className="max-w-md text-xs">
                This product uses the arXiv API but is not endorsed by
                arXiv. All rights to papers remain with their authors
                and publishers.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
