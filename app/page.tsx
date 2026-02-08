"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import {
  Flame,
  CheckCircle,
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  BookOpen,
  Search,
  Globe,
  Check,
} from "lucide-react";

export default function LandingPage() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [showcaseTab, setShowcaseTab] = useState(0);
  const touchStartX = useRef<number | null>(null);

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

    const elements = document.querySelectorAll(".scroll-reveal, .scroll-reveal-left, .scroll-reveal-right");
    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  const SLIDES = [
    {
      title: "Save Anywhere, Work Everywhere",
      description:
        "Save papers on your phone, pick up where you left off on desktop. Your library syncs across all your devices.",
      image: "/paperswipeflow.png",
      alt: "PaperSwipe cross-device workflow showing paper saved on phone and accessed on desktop",
    },
    {
      title: "Mobile-First Discovery",
      description:
        "Swipe through papers on your phone during your commute, in the lab, or between meetings. Research fits your life.",
      image: "/mobilefocus.png",
      alt: "Mobile-first research paper discovery with swipe interface on smartphone",
    },
    {
      title: "Your Research Library",
      description:
        "Sync your papers across devices and view PDFs instantly — no downloads, no file transfers.",
      image: "/librarymac.png",
      alt: "PaperSwipe research library with synced papers and instant PDF viewing on Mac",
    },
    {
      title: "Reading Lists",
      description:
        "Create and share curated reading lists of papers effortlessly with your team or the world.",
      image: "/readinglist.png",
      alt: "Curated reading lists for sharing research papers with collaborators",
    },
  ];

  const goToSlide = (index: number) => {
    setActiveSlide(index);
  };

  const prevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  };

  const nextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % SLIDES.length);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 text-foreground">
      {/* ── Section 1: Hero & Bento Grid ── */}
      <section className="relative overflow-hidden pt-6 sm:pt-10 pb-12 sm:pb-16">
        {/* Background glow blobs */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[600px] w-[800px] rounded-full bg-teal-600/8 blur-[120px]" />
          <div className="absolute bottom-0 right-0 h-96 w-96 rounded-full bg-emerald-600/6 blur-[100px]" />
        </div>

        <div className="mx-auto max-w-6xl px-4">
          {/* Headline */}
          <div className="text-center mb-8 sm:mb-16">
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-tight mb-4 sm:mb-6">
              Stop wasting hours finding papers.{" "}
              <span className="bg-gradient-to-r from-teal-500 to-emerald-500 bg-clip-text text-transparent">
                Start reading the right ones.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
              474M+ papers from arXiv, bioRxiv &amp; medRxiv. AI learns what you
              like. Swipe right to save, left to skip. No sign-up required to
              browse.
            </p>
          </div>

          {/* Feature Slideshow */}
          <div className="max-w-5xl mx-auto">
            {/* Image area */}
            <div
              className="relative h-[280px] sm:h-[480px] overflow-hidden group"
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const diff = touchStartX.current - e.changedTouches[0].clientX;
                if (Math.abs(diff) > 50) {
                  if (diff > 0) nextSlide();
                  else prevSlide();
                }
                touchStartX.current = null;
              }}
            >
              {SLIDES.map((slide, i) => (
                <div
                  key={slide.title}
                  className={`absolute inset-0 transition-opacity duration-500 ${
                    i === activeSlide
                      ? "opacity-100"
                      : "opacity-0 pointer-events-none"
                  }`}
                >
                  <Image
                    src={slide.image}
                    alt={slide.alt}
                    fill
                    className="object-contain"
                  />
                </div>
              ))}
              {/* Prev/Next buttons */}
              <button
                onClick={prevSlide}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white dark:hover:bg-gray-700 shadow-sm"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={nextSlide}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border border-gray-200 dark:border-gray-700 flex items-center justify-center text-gray-600 dark:text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white dark:hover:bg-gray-700 shadow-sm"
                aria-label="Next slide"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Caption + controls */}
            <div className="p-6">
              <div className="text-center mb-4 min-h-[72px] flex flex-col items-center justify-center">
                <h3 className="text-lg font-semibold mb-1">
                  {SLIDES[activeSlide].title}
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  {SLIDES[activeSlide].description}
                </p>
              </div>

              {/* Dot indicators */}
              <div className="flex items-center justify-center gap-2">
                {SLIDES.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => goToSlide(i)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      i === activeSlide
                        ? "w-6 bg-teal-500"
                        : "w-2 bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 dark:hover:bg-gray-500"
                    }`}
                    aria-label={`Go to slide ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* CTA buttons */}
          <div className="mt-8 sm:mt-12 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <Link
              href="/deck"
              className="group inline-flex items-center gap-2 px-6 sm:px-8 py-3 sm:py-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold shadow-lg shadow-orange-500/20 hover:shadow-xl hover:shadow-orange-500/25 active:scale-95 sm:hover:scale-105 transition-all w-full sm:w-auto justify-center"
            >
              <Flame className="h-5 w-5" />
              Start swiping — it&apos;s free
              <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <button
              onClick={() => {
                const demoSection = document.getElementById("demo-section");
                demoSection?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                });
              }}
              className="group inline-flex items-center gap-2 px-6 sm:px-8 py-3 sm:py-3.5 border border-gray-300 dark:border-gray-700 rounded-xl text-gray-600 dark:text-gray-300 font-semibold hover:border-teal-500/50 hover:text-teal-600 dark:hover:text-white hover:shadow-lg transition-all w-full sm:w-auto justify-center"
            >
              See how it works
              <ChevronDown className="h-5 w-5 group-hover:translate-y-1 transition-transform animate-bounce" />
            </button>
          </div>

          {/* Stats bar */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 mt-8 text-sm text-muted-foreground">
            <span>474M+ papers</span>
            <span className="hidden sm:inline">&middot;</span>
            <span>arXiv &middot; bioRxiv &middot; medRxiv</span>
            <span className="hidden sm:inline">&middot;</span>
            <span>Free forever</span>
          </div>
        </div>
      </section>

      {/* ── Feature Showcase ── */}
      <section
        id="demo-section"
        className="relative py-16 bg-gray-50 dark:bg-[#141210]"
      >
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <div className="text-center mb-8">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              See it in action
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              From discovery to deep analysis — PaperSwipe covers your entire
              research workflow.
            </p>
          </div>

          {/* Tab buttons */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 mb-8">
            {["Discover Papers", "Review Interesting", "Focus on Analysis"].map(
              (label, i) => (
                <button
                  key={label}
                  onClick={() => setShowcaseTab(i)}
                  className={`px-5 sm:px-7 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    showcaseTab === i
                      ? "bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                      : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-700"
                  }`}
                >
                  {label}
                </button>
              ),
            )}
          </div>

          {/* Image container */}
          <div className="relative w-full rounded-lg overflow-hidden bg-white dark:bg-[#1c1917] border border-gray-200 dark:border-gray-700 shadow-xl">
            {/* Mobile: natural height, Desktop: fixed height */}
            <div className="relative sm:h-[540px] md:h-[640px]">
              {["/step1.png", "/step2.png", "/step3.png"].map((src, i) => (
                <div
                  key={src}
                  className={`transition-opacity duration-500 sm:!absolute sm:!inset-0 ${
                    i === showcaseTab
                      ? "opacity-100 relative"
                      : "opacity-0 pointer-events-none absolute inset-0"
                  }`}
                >
                  <Image
                    src={src}
                    alt={
                      [
                        "PaperSwipe swipe interface for discovering research papers from arXiv and bioRxiv",
                        "Review saved papers in Hot queue with PDF preview",
                        "Deep dive into papers with PDF annotations and project organization",
                      ][i]
                    }
                    width={1200}
                    height={800}
                    className="w-full h-auto sm:absolute sm:inset-0 sm:w-full sm:h-full sm:object-contain sm:object-top"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: Replace Your Stack ── */}
      <section className="py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mt-24 mb-16">
            Replace your entire messy{" "}
            <span className="bg-gradient-to-r from-teal-500 to-emerald-500 dark:from-teal-300 dark:to-emerald-300 bg-clip-text text-transparent">
              research stack.
            </span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            {/* Left: Messy stack */}
            <div
              className="relative glow-card p-8 border-red-500/20 hover:border-red-500/30"
              style={{ boxShadow: "0 0 20px rgba(239,68,68,0.1)" }}
            >
              <h3 className="text-lg font-semibold text-gray-600 dark:text-gray-300 mb-6 text-center">
                Your current workflow
              </h3>
              <div className="space-y-4">
                {[
                  {
                    icon: Search,
                    label: "Google Scholar",
                    color: "text-blue-500",
                  },
                  {
                    icon: Globe,
                    label: "Browser tabs",
                    color: "text-blue-400",
                  },
                  { icon: BookOpen, label: "Zotero", color: "text-red-400" },
                  {
                    icon: X,
                    label: "Easy library sync",
                    color: "text-red-400",
                  },
                  {
                    icon: X,
                    label: "Adapted for mobile",
                    color: "text-red-400",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-500/5 border border-red-500/20"
                  >
                    <item.icon
                      className={`w-5 h-5 ${item.color} flex-shrink-0`}
                    />
                    <span className="text-gray-700 dark:text-gray-200 font-medium">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: PaperSwipe */}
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
                  "Gamified Discovery",
                  "Graph Discovery",
                  "Library Management",
                  "Cloud Sync",
                  "Notes in Markdown",
                  "iPad Annotations",
                ].map((feature) => (
                  <div
                    key={feature}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-teal-600/5 border border-teal-600/20"
                  >
                    <CheckCircle className="w-5 h-5 text-teal-600 dark:text-teal-400 flex-shrink-0" />
                    <span className="text-gray-700 dark:text-gray-200 font-medium">
                      {feature}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: How It Works ── */}
      <section className="py-20 bg-gray-50 dark:bg-[#141210]">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            How It Works
          </h2>
          <p className="text-muted-foreground text-center mb-16 max-w-2xl mx-auto">
            Inspired by &quot;How to Read a Paper&quot; — a proven 3-pass
            approach to efficient research
          </p>

          {/* Timeline */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            {/* Connector lines (desktop only) */}
            <div className="hidden md:block absolute top-[120px] left-[33%] right-[33%] h-px bg-gradient-to-r from-teal-500/30 via-emerald-500/30 to-teal-500/30 z-0" />

            {/* Step 1 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-teal-400">
                  1
                </div>
                <h3 className="text-lg font-semibold">Explore Papers</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Search by topic, author, or journal to build a custom deck — or
                browse our library of over <strong>474 million</strong> papers.
                Read abstracts and swipe right to add interesting papers to your
                Hot list, or left to skip.
              </p>
              <p className="text-sm text-muted-foreground">
                Hot is your 24-hour reading queue — a shortlist of papers worth
                a closer look. Quick triage means you spend less time searching
                and more time reading.
              </p>
            </div>

            {/* Step 2 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-emerald-400">
                  2
                </div>
                <h3 className="text-lg font-semibold">Review in Hot</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Open the full PDF, skim the introduction, and decide if a paper
                is worth saving. Preview without downloading — everything loads
                instantly in the app.
              </p>
              <p className="text-sm text-muted-foreground">
                Papers expire from Hot after 24 hours. This gentle urgency keeps
                your queue fresh and prevents the endless &quot;I&apos;ll read
                it later&quot; backlog.
              </p>
            </div>

            {/* Step 3 */}
            <div className="glow-card p-6 relative z-10">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-teal-400">
                  3
                </div>
                <h3 className="text-lg font-semibold">Deep Dive</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Save papers to projects for in-depth study. Organize by topic,
                highlight PDFs, draw on figures, and take notes — all synced
                across your devices.
              </p>
              <p className="text-sm text-muted-foreground">
                Share your curated reading lists with collaborators or make them
                public. Everything you need to go from discovery to deep
                understanding in one place.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 4: Pricing ── */}
      <section id="pricing" className="py-20 bg-white dark:bg-[#0c0a09]">
        <div className="mx-auto max-w-4xl px-4 scroll-reveal">
          <h2 className="text-3xl sm:text-4xl font-bold text-center mb-4">
            Simple, transparent pricing
          </h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            Start free forever. Upgrade to Beta Lifetime for unlimited saves
            and AI features.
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
                Perfect to get started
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
                href="/deck"
                className="block w-full text-center py-3 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-semibold hover:border-gray-400 dark:hover:border-gray-500 hover:text-gray-900 dark:hover:text-white transition-all"
              >
                Get Started Free
              </Link>
            </div>

            {/* Beta Card (Hero) */}
            <div className="glow-card-intense p-8 flex flex-col relative overflow-hidden">
              {/* Badge */}
              <div className="absolute top-4 right-4 px-3 py-1 rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 text-xs font-bold text-white">
                Limited Time Beta Offer
              </div>

              <h3 className="text-2xl font-bold mb-2">Beta Lifetime</h3>
              <p className="text-muted-foreground text-sm mb-6">
                Everything, forever
              </p>
              <div className="mb-6">
                <span className="text-4xl font-bold bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
                  &euro;59
                </span>
                <span className="text-base font-normal text-gray-500 ml-2">
                  one-time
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
                className="block w-full text-center py-3 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold shadow-lg shadow-orange-500/20 hover:shadow-xl hover:scale-[1.02] transition-all"
              >
                Get Beta Access — &euro;59
              </Link>
              <p className="text-xs text-muted-foreground text-center mt-3">
                After Beta: &euro;19/month subscription
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer & Trust ── */}
      <section className="relative py-20 bg-gray-50 dark:bg-[#0c0a09] dot-grid-pattern">
        <div className="mx-auto max-w-5xl px-4 scroll-reveal">
          {/* Final CTA */}
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Start discovering smarter today
            </h2>
            <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
              Join researchers worldwide who use PaperSwipe to stay current with
              the latest research.
            </p>
            <Link
              href="/deck"
              className="inline-flex items-center gap-2 px-10 py-4 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 hover:from-orange-600 hover:to-red-600 text-white font-semibold text-lg shadow-lg shadow-orange-500/20 hover:shadow-xl hover:shadow-orange-500/25 hover:scale-105 transition-all"
            >
              Start swiping — it&apos;s free
            </Link>
            <p className="mt-4 text-sm text-muted-foreground">
              No credit card required &middot; Upgrade anytime
            </p>
          </div>

          {/* Links */}
          <div className="border-t border-gray-200 dark:border-gray-800 pt-8">
            <div className="flex flex-wrap items-center justify-center gap-6 text-sm mb-6">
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
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
              >
                Community
              </a>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-sm text-muted-foreground text-center">
              <p>&copy; {new Date().getFullYear()} PaperSwipe</p>
              <span className="hidden sm:inline">&middot;</span>
              <p className="max-w-md text-xs">
                This product uses the arXiv API but is not endorsed by arXiv.
                All rights to papers remain with their authors and publishers.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
