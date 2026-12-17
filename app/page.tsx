"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Github } from "lucide-react";
import { trackEvent } from "@/lib/clarity";
import SampleDeck from "./SampleDeck";

const steps = [
  ["Discover", "Pick a topic, author or journal. Skim the abstracts and send promising papers to Review."],
  ["Review", "You have 24 hours to revisit the queue. Open the PDF, skim the figures and keep the papers you want to study."],
  ["Read", "Save a paper to a collection. Highlight a result, mark up a figure or write down a question for your next lab meeting."],
];

const repository = "https://github.com/Wojak27/paperswipe";

const links = [
  ["GitHub", repository],
  ["Documentation", "/wiki/getting-started"], ["Roadmap", "/features#roadmap"],
  ["FAQ", "/faq"], ["Blog", "/blog"], ["Privacy policy", "/privacy"],
  ["Terms of service", "/terms"], ["Sitemap", "/sitemap.xml"],
  ["Discord", "https://discord.gg/bCz5aFwP2z"], ["Reddit", "https://www.reddit.com/r/PaperSwipe/"],
];

const action = "inline-flex min-h-12 items-center gap-4 rounded-md bg-[#176b60] px-5 font-semibold text-white hover:bg-[#12564d]";
const heading = "font-serif text-4xl leading-tight sm:text-5xl sm:leading-tight";
const link = "text-[#176b60] dark:text-teal-300 underline underline-offset-4 hover:decoration-2";
const section = "border-t border-[#d9d8d0] py-14 dark:border-border sm:py-20";

export default function LandingPage() {
  return (
    <div className="landing-page [overflow-wrap:anywhere] bg-[#f8f7f3] text-[#20221f] dark:bg-background dark:text-foreground">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="grid grid-cols-1 items-center gap-12 pb-14 pt-12 sm:mx-auto sm:max-w-xl lg:max-w-none lg:grid-cols-2 lg:gap-14 lg:py-20">
          <div>
            <h1 className="font-serif text-balance text-[clamp(2rem,10vw,4.5rem)] leading-[1.15] tracking-[-0.02em] lg:text-[clamp(3.5rem,5.6vw,4.5rem)]">
              Find papers<br />worth <span className="text-[#176b60] dark:text-teal-300">reading.</span>
            </h1>
            <p className="mb-8 mt-6 max-w-md text-lg leading-relaxed sm:text-xl">
              Browse new research, skim abstracts and build a reading list you’ll actually get through.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link className={action} href="/console/deck" onClick={() => trackEvent("hero_cta_clicked")}>
                Start swiping <ArrowRight size={18} />
              </Link>
              <span className="text-sm text-muted-foreground">No account required</span>
            </div>
            <a href={repository} className="mt-5 inline-flex items-center gap-2 text-sm font-medium hover:underline underline-offset-4">
              <Github size={16} aria-hidden="true" />
              Open source on GitHub ↗
            </a>
          </div>
          <SampleDeck />
        </section>

        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 border-t py-6 sm:justify-between">
          <span className="text-sm text-muted-foreground">Browse research from</span>
          {["arXiv", "bioRxiv", "medRxiv", "OpenAlex"].map(name => (
            <span className="font-serif text-xl sm:text-2xl" key={name}>{name}</span>
          ))}
          <span className="text-sm text-muted-foreground">and more</span>
        </div>

        <section id="workflow" className={section + " scroll-mt-6"}>
          <h2 className={heading}>A paper in three passes</h2>
          <p className="mt-4 text-muted-foreground">
            Adapted from S. Keshav’s <a className={link} href="https://dl.acm.org/doi/10.1145/1273445.1273458">How to Read a Paper</a>.
          </p>
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-12">
            {steps.map(([title, detail], i) => (
              <li key={title} className="border-t pt-4">
                <h3 className="mb-3 flex items-baseline gap-4 font-serif text-3xl">
                  <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>{title}
                </h3>
                <p className="leading-7">{detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={section + " grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}>
          <div>
            <h2 className={heading}>Your research library</h2>
            <p className="my-6 leading-7">
              Keep PDFs and notes together by topic or chapter. Follow a citation to the next paper, bring over your Zotero library or export a collection to BibTeX.
            </p>
            <Link className={link} href="/features">Explore all features →</Link>
          </div>
          <Image src="/tut_images/projects_existing.jpg" alt="A PaperSwipe collection with notes and an inline PDF reader"
            width={1640} height={990} sizes="(min-width: 1024px) 620px, 95vw" className="h-auto w-full rounded border" />
        </section>

        <section id="pricing" className={section + " scroll-mt-6"}>
          <h2 className={heading}>Pricing</h2>
          <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-16">
            <div className="border-t pt-5">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 font-serif text-3xl">Free <span>€0</span></h3>
              <p className="my-5 leading-7">Save 10 papers and add 5 bookmarks a day. Organise your reading in two collections. No card required.</p>
              <Link className={link} href="/console/deck">Browse papers →</Link>
            </div>
            <div className="border-t pt-5">
              <h3 className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 font-serif text-3xl">Pro <span>€4.99 <small className="font-sans text-sm">/ month</small></span></h3>
              <p className="my-5 leading-7">Unlimited saves, bookmarks and notes, plus PDF uploads, Zotero and citation graphs.</p>
              <Link className={link} href="/pricing">Compare plans →</Link>
              <p className="mt-4 text-sm text-muted-foreground">Keep the beta price while subscribed. New subscriptions will be €9.99/month after beta.</p>
            </div>
          </div>
        </section>

        <section className={section + " flex flex-col items-start gap-8 sm:flex-row sm:gap-12"}>
          <Image src="/profile-photo.jpg" width={112} height={112} alt="Karol Wojtulewicz" className="size-24 rounded-full object-cover sm:size-28" />
          <div className="max-w-3xl">
            <blockquote className="font-serif text-3xl leading-tight sm:text-4xl">
              “I built PaperSwipe because I was tired of losing papers in browser tabs.”
            </blockquote>
            <p className="mt-5 font-semibold">Karol Wojtulewicz</p>
            <p className="mb-7 text-sm text-muted-foreground">PhD researcher at Linköping University / WASP</p>
            <div className="flex flex-wrap items-center gap-6">
              <Link className={action} href="/console/deck" onClick={() => trackEvent("footer_cta_clicked")}>Start swiping <ArrowRight size={18} /></Link>
              <Link className={link} href="/about">Read the full story</Link>
            </div>
          </div>
        </section>

        <footer className="border-t py-10 text-sm">
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
            {links.map(([label, href]) => <Link className="hover:underline" key={href} href={href}>{label}</Link>)}
          </nav>
          <p className="mt-6 text-xs leading-5 text-muted-foreground">
            © {new Date().getFullYear()} PaperSwipe. This product uses the arXiv API but is not endorsed by arXiv. All rights to papers remain with their authors and publishers.
          </p>
        </footer>
      </div>
    </div>
  );
}
