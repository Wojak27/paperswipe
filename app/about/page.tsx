import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ProfilePhoto from "@/components/shared-ui/ProfilePhoto";

export const metadata: Metadata = {
  title: "About Us - Our Story",
  description: "Learn about PaperSwipe and how it helps researchers discover papers faster using AI-powered recommendations. Built by a PhD researcher, for researchers.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "About PaperSwipe - Our Story",
    description: "Built by a PhD researcher to solve the paper discovery problem. Learn how PaperSwipe makes research discovery fast and efficient.",
  },
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-background">
      <article className="max-w-2xl mx-auto px-4 py-8 md:py-16 sm:px-6">
        <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-10">
          Why PaperSwipe exists
        </h1>

        <div className="space-y-6 text-base leading-relaxed text-muted-foreground">
          <p>
            During my PhD at{" "}
            <a href="https://wasp-sweden.org/" target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground transition-colors">
              WASP
            </a>{" "}
            (Wallenberg AI, Autonomous Systems and Software Program) at Linköping University,
            I noticed I was spending an unreasonable amount of time just trying to keep up with new papers.
            Every morning: open arXiv, scroll through listings, skim abstracts, open tabs, forget half of them
            by lunch. Repeat.
          </p>

          <p>
            The frustrating part was that the actual reading wasn't the bottleneck. It was the{" "}
            <em>triage</em> — figuring out which papers deserved my time in the first place. I'd spend
            an hour just to find three papers worth reading.
          </p>

          <p>
            I kept thinking about Keshav's{" "}
            <a href="https://dl.acm.org/doi/10.1145/1273445.1273458" target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground transition-colors">
              three-pass method
            </a>{" "}
            for reading papers. The first pass is supposed to take 5-10 minutes — you scan the title,
            abstract, and headings to decide if a paper is worth a deeper look. But when you have 50+
            new papers a day, even that first pass becomes a slog.
          </p>

          <p>
            So I built PaperSwipe to make that first pass instant. Swipe right if it looks interesting,
            left if it doesn't. Your "hot" papers collect in one place for a proper second pass.
            Papers that survive get organized into projects for deep reading. The whole workflow maps
            to how researchers actually process papers — I just made each step faster.
          </p>

          <p>
            The AI side of it learns from your swipes and starts surfacing papers you'd likely care about.
            Not as a replacement for browsing, but as an extra signal on top of recency and category filters.
          </p>

          <p>
            PaperSwipe is still early. I'm working on it alongside my PhD research, and there's a lot
            I want to add — better collaboration features, smarter recommendations, deeper integration
            with reference managers. If you have ideas or feedback, I genuinely want to hear them.
          </p>
        </div>

        <hr className="my-12 border-border" />

        {/* About me */}
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <ProfilePhoto />
          <div>
            <h2 className="text-lg font-semibold text-foreground">Karol Wojtulewicz</h2>
            <p className="text-sm text-muted-foreground mb-3">
              PhD Researcher, Linköping University / WASP
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              I work on computer vision and neural networks for real-world applications — segmentation
              networks, large-scale data classification, that kind of thing. When I'm not training
              models or reading papers, I'm probably building PaperSwipe.
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <a
                href="https://www.linkedin.com/in/karol-wojtulewicz-8a207b11a/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground transition-colors"
              >
                LinkedIn
              </a>
              <a
                href="https://www.reddit.com/r/PaperSwipe/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground transition-colors"
              >
                r/PaperSwipe
              </a>
            </div>
          </div>
        </div>

        <hr className="my-12 border-border" />

        <div className="text-center">
          <p className="text-muted-foreground mb-4">
            Want to give it a try?
          </p>
          <Link
            href="/console/deck"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-semibold shadow-lg shadow-slate-800/20 transition-all"
          >
            Start swiping
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </article>
    </main>
  );
}
