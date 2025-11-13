"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import {
  Flame,
  Bookmark,
  Sparkles,
  Zap,
  ChevronRight,
  CheckCircle,
  Brain,
  X,
  Heart,
} from "lucide-react";
import SwipeCard from "@/components/SwipeCard";
import SimpleSwipeCard, {
  SimpleSwipeCardRef,
} from "@/components/SimpleSwipeCard";
import AnimatedText from "@/components/AnimatedText";
import { ArxivPaper } from "@/lib/arxiv";
import { PDFCacheProvider } from "@/lib/pdfCache";

const DEMO_PAPERS: ArxivPaper[] = [
  {
    id: "demo-how-to-read",
    version: 1,
    title: "How to Read a Research Compendium",
    authors: ["Ben Marwick", "Carl Boettiger", "Lincoln Mullen"],
    abstract:
      "Combining data, code, and text in a research compendium enables computational reproducibility of research findings. This paper provides practical guidance on reading and evaluating research compendia to assess their transparency and reproducibility. We introduce the concept of a research compendium as a comprehensive scholarly object that includes all materials needed to reproduce computational results.",
    categories: ["cs.GL", "cs.DL"],
    published_at: "2018-06-25T17:14:32Z",
    pdf_url: "/HowtoReadPaper.pdf",
    abs_url: "https://arxiv.org/abs/1806.09525",
  },
  {
    id: "demo-attention",
    version: 5,
    title: "Attention Is All You Need",
    authors: [
      "Ashish Vaswani",
      "Noam Shazeer",
      "Niki Parmar",
      "Jakob Uszkoreit",
      "Llion Jones",
      "Aidan N. Gomez",
      "Lukasz Kaiser",
      "Illia Polosukhin",
    ],
    abstract:
      "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. The best performing models also connect the encoder and decoder through an attention mechanism. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.",
    categories: ["cs.CL", "cs.LG"],
    published_at: "2017-06-12T17:57:34Z",
    pdf_url: "/NIPS-2017-attention-is-all-you-need-Paper.pdf",
    abs_url: "https://arxiv.org/abs/1706.03762",
  },
  {
    id: "demo-unet",
    version: 1,
    title: "U-Net: Convolutional Networks for Biomedical Image Segmentation",
    authors: ["Olaf Ronneberger", "Philipp Fischer", "Thomas Brox"],
    abstract:
      "There is large consent that successful training of deep networks requires many thousand annotated training samples. In this paper, we present a network and training strategy that relies on the strong use of data augmentation to use the available annotated samples more efficiently. The architecture consists of a contracting path to capture context and a symmetric expanding path that enables precise localization.",
    categories: ["cs.CV"],
    published_at: "2015-05-18T20:32:03Z",
    pdf_url: "/1505.04597v1.pdf",
    abs_url: "https://arxiv.org/abs/1505.04597",
  },
];

export default function LandingPage() {
  const [currentCard, setCurrentCard] = useState(0);
  const cardRef = useRef<SimpleSwipeCardRef>(null);

  const handleSkip = () => {
    cardRef.current?.swipeLeft();
  };

  const handleHot = () => {
    cardRef.current?.swipeRight();
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      {/* Hero with Interactive Demo */}
      <section className="relative overflow-hidden min-h-[90vh] flex items-center">
        {/* Background decoration */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute top-1/4 right-[-10%] h-96 w-96 rounded-full bg-fuchsia-400/10 blur-3xl" />
          <div className="absolute bottom-1/4 left-[-10%] h-96 w-96 rounded-full bg-indigo-400/10 blur-3xl" />
        </div>

        <div className="mx-auto px-4 py-12 max-w-screen-xl">
          <div className="grid gap-12 items-center">
            {/* Left: Text content */}
            <div className="text-center lg:text-left space-y-6">
              {/* <div className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-100 to-fuchsia-100 rounded-full text-sm font-medium text-slate-800">
                <Sparkles className="h-4 w-4" />
                AI-Powered Research Discovery
              </div> */}

              <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-tight text-center">
                Research exploration
                <br />
                <AnimatedText
                  words={["Gamified", "Simplified", "Swipey-Fied"]}
                  className="bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 bg-clip-text text-transparent"
                  typingSpeed={80}
                  deletingSpeed={40}
                  pauseDuration={1500}
                />
              </h1>

              <p className="text-lg text-slate-600 max-w-xl m-auto">
                Swipe through arXiv papers like Tinder. Hot papers you love,
                skip the rest. AI-powered feeds help you discover breakthroughs
                faster.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-4 justify-center ">
                <Link
                  href="/try"
                  className="group inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-white font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all"
                >
                  <Flame className="h-5 w-5" />
                  Start swiping now
                  <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-4 pt-8 max-w-md mx-auto">
                <div className="text-center lg:text-left">
                  <div className="text-2xl font-bold text-slate-900">
                    10/day
                  </div>
                  <div className="text-xs text-slate-600">Hot saves free</div>
                </div>
                <div className="text-center lg:text-left">
                  <div className="text-2xl font-bold text-slate-900">∞</div>
                  <div className="text-xs text-slate-600">Skips</div>
                </div>
                <div className="text-center lg:text-left">
                  <div className="text-2xl font-bold text-slate-900">3</div>
                  <div className="text-xs text-slate-600">Feed modes</div>
                </div>
              </div>
            </div>

            {/* Right: Interactive card demo */}
            <div className="relative">
              <PDFCacheProvider>
                {/* Card stack - 3 cards like /deck */}
                <div
                  className="relative w-full"
                  style={{
                    minHeight: "min(600px, 85vh)",
                    maxHeight: "calc(100vh - 280px)",
                  }}
                >
                  {/* Render stack of 3 cards (current + 2 behind) */}
                  {[2, 1, 0].map((offset) => {
                    const index = (currentCard + offset) % DEMO_PAPERS.length;
                    const isTopCard = offset === 0;
                    const zIndex = 30 - offset * 10;
                    const scale = 1 - offset * 0.03;
                    const translateY = offset * 12;

                    return (
                      <div
                        key={index}
                        className={
                          isTopCard
                            ? "relative"
                            : "absolute top-0 left-0 right-0"
                        }
                        style={{
                          zIndex,
                          transform: !isTopCard
                            ? `scale(${scale}) translateY(${translateY}px)`
                            : undefined,
                          pointerEvents: isTopCard ? "auto" : "none",
                          transition: "transform 0.3s ease-out",
                          minHeight: isTopCard ? "auto" : "500px",
                          maxHeight: "none",
                          overflow: !isTopCard ? "hidden" : "visible",
                        }}
                      >
                        <SimpleSwipeCard
                          ref={isTopCard ? cardRef : null}
                          onSwipeLeft={
                            isTopCard
                              ? () => {
                                  setCurrentCard(
                                    (prev) => (prev + 1) % DEMO_PAPERS.length
                                  );
                                }
                              : undefined
                          }
                          onSwipeRight={
                            isTopCard
                              ? () => {
                                  setCurrentCard(
                                    (prev) => (prev + 1) % DEMO_PAPERS.length
                                  );
                                }
                              : undefined
                          }
                        >
                          <SwipeCard
                            paper={DEMO_PAPERS[index]}
                            onDetail={() => {}}
                            fontScale={0.85}
                          />
                        </SimpleSwipeCard>
                      </div>
                    );
                  })}
                  <div className="absolute top-[50%] left-0 right-0 w-full  flex flex-col items-center gap-4 justify-center ">
                    <b>You Catch the Gist!</b>
                    <span>Start swiping with PaperSwipe for free!</span>
                    <Link
                      href="/try"
                      className="group inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-white font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all"
                    >
                      <Flame className="h-5 w-5" />
                      Show me the NEWEST papers!
                      <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </div>
              </PDFCacheProvider>

              {/* Manual swipe controls - matching /deck style */}
              <div className="sticky bottom-2 left-0 right-0 z-50 px-4">
                <div className="bg-white/95 backdrop-blur-sm border-2 border-slate-200 rounded-2xl shadow-2xl p-4">
                  <div className="flex items-stretch justify-center gap-3">
                    {/* Skip Button */}
                    <button
                      onClick={handleSkip}
                      className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] border-2 border-slate-300 hover:bg-red-50 hover:border-red-500 hover:text-red-500 transition-all rounded-xl bg-white"
                      aria-label="Skip paper"
                    >
                      <X className="h-8 w-8" />
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">SKIP</span>
                        <span className="text-[10px] sm:text-xs text-slate-500">Press X</span>
                      </div>
                    </button>

                    {/* Interested Button */}
                    <button
                      onClick={handleHot}
                      className="flex-1 flex flex-col items-center justify-center gap-2 h-[72px] sm:h-[80px] bg-gradient-to-br from-pink-500 to-red-500 hover:from-pink-600 hover:to-red-600 text-white shadow-lg hover:shadow-xl transition-all rounded-xl border-0"
                      aria-label="Interested in paper"
                    >
                      <Heart className="h-8 w-8 fill-current" />
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="font-bold text-xs sm:text-sm uppercase tracking-wide">INTERESTED</span>
                        <span className="text-[10px] sm:text-xs text-white/80">Press I</span>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Why researchers love it
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              Built for speed, powered by AI, designed for discovery
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            <FeatureCard
              icon={<Brain className="h-6 w-6" />}
              title="Smart AI Recommendations"
              gradient="from-purple-500 to-indigo-500"
            >
              Vector search + Thompson sampling exploration helps you discover
              papers you didn't know you needed.
            </FeatureCard>

            <FeatureCard
              icon={<Zap className="h-6 w-6" />}
              title="Lightning Fast Triage"
              gradient="from-amber-500 to-orange-500"
            >
              Swipe through 50 papers in 5 minutes. No more endless scrolling
              through arXiv feeds.
            </FeatureCard>

            <FeatureCard
              icon={<Bookmark className="h-6 w-6" />}
              title="Organized Collections"
              gradient="from-blue-500 to-cyan-500"
            >
              Save to projects, preview PDFs, and keep track of what matters. 20
              papers/project free.
            </FeatureCard>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 bg-gradient-to-b from-white to-slate-50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              How It Works
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              Inspired by &quot;How to Read a Paper&quot; — a proven 3-pass
              approach to efficient research
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <StepCard
              number={1}
              title="First Pass: Swipe & Skim"
              description="Swipe through papers and read abstracts. Right = Hot (interesting), Left = Skip. Quick triage to identify promising research in seconds."
            />
            <StepCard
              number={2}
              title="Second Pass: Today's Hot"
              description="Sift through your curated 'Today's Hot' collection. Preview PDFs, read introductions, assess relevance. Papers stay in Hot for 24 hours only."
            />
            <StepCard
              number={3}
              title="Third Pass: Deep Dive"
              description="Save papers to projects for in-depth study. Organize by topic, add bookmarks. Papers are automatically removed from Hot after 24h if not saved."
            />
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Simple, transparent pricing
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              Start free forever. Upgrade to Plus for unlimited saves and AI
              features.
            </p>
          </div>

          <div className="max-w-4xl mx-auto">
            <div className="rounded-3xl border-2 border-slate-200 bg-gradient-to-br from-slate-50 to-white p-8 md:p-12 shadow-xl">
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div>
                  <h3 className="text-3xl font-bold mb-4">
                    Start free, upgrade when ready
                  </h3>
                  <ul className="space-y-3 text-slate-700">
                    <li className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>
                        <strong>Free:</strong> 10 hot saves/day, 5
                        bookmarks/day, New & Relevant modes
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
                      <span>
                        <strong>Plus:</strong> Unlimited saves, Smart AI feed,
                        vector search, 5GB storage
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="text-center md:text-left">
                  <div className="inline-block rounded-2xl bg-slate-900 p-8 text-white shadow-2xl">
                    <p className="text-sm uppercase tracking-wide text-slate-400 mb-2">
                      Plus tier
                    </p>
                    <p className="text-4xl font-bold mb-1">
                      $9.99<span className="text-xl font-normal">/mo</span>
                    </p>
                    <p className="text-sm text-slate-400 mb-6">
                      Unlock all features
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-block w-full px-6 py-3 bg-white text-slate-900 font-semibold rounded-xl hover:bg-slate-100 transition-colors"
                    >
                      View all plans
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 bg-gradient-to-br from-indigo-600 via-fuchsia-600 to-rose-600 text-white">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-5xl font-bold mb-6">
            Ready to find your next breakthrough?
          </h2>
          <p className="text-xl text-white/90 mb-8 max-w-2xl mx-auto">
            Join researchers who've already discovered thousands of papers with
            PaperSwipe.
          </p>
          <Link
            href="/try"
            className="inline-flex items-center gap-2 rounded-2xl bg-white text-slate-900 px-8 py-4 text-lg font-semibold shadow-2xl hover:scale-105 transition-transform"
          >
            <Flame className="h-6 w-6" />
            Start swiping now
          </Link>
          <p className="mt-4 text-sm text-white/80">
            No credit card required • Free forever tier
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-600">
            <p>
              © {new Date().getFullYear()} PaperSwipe • Fast research triage
            </p>
            <p className="max-w-md text-xs text-center">
              This product uses the arXiv API but is not endorsed by arXiv. All
              rights to papers remain with their authors and publishers.
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}

function FeatureCard({
  icon,
  title,
  children,
  gradient,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  gradient: string;
}) {
  return (
    <div className="group relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-xl transition-all">
      <div
        className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-5 transition-opacity`}
      />
      <div
        className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} text-white mb-4`}
      >
        {icon}
      </div>
      <h3 className="text-lg font-bold mb-2">{title}</h3>
      <p className="text-sm text-slate-600">{children}</p>
    </div>
  );
}

function StepCard({
  number,
  title,
  description,
}: {
  number: number;
  title: string;
  description: string;
}) {
  return (
    <div className="relative">
      <div className="flex flex-col items-center text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white text-xl font-bold mb-4 shadow-lg">
          {number}
        </div>
        <h3 className="text-xl font-bold mb-2">{title}</h3>
        <p className="text-slate-600">{description}</p>
      </div>
    </div>
  );
}
