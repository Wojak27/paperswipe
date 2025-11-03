import Link from 'next/link';
import { Flame, Bookmark, Sparkles, Shield, Zap, ChevronRight, CheckCircle, Brain } from "lucide-react";

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-slate-50 text-slate-900">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-24 right-[-20%] h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <div className="absolute -bottom-16 left-[-10%] h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />
        </div>
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              Swipe through today's <span className="bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 bg-clip-text text-transparent">arXiv</span>.
              <br className="hidden sm:block" /> Find the good stuff fast.
            </h1>
            <p className="mt-4 text-slate-600 sm:text-lg">
              Pick a field or drop a few seed papers. Swipe <span className="font-medium">Hot</span> to save, <span className="font-medium">Skip</span> to triage. Ten Hot saves per day are free.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <Link href="/try" className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-white font-semibold shadow hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400">
                <Flame className="h-5 w-5" /> Try now
              </Link>
              <a href="#features" className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 px-5 py-3 font-semibold hover:bg-white">
                Learn more
              </a>
            </div>
            <p className="mt-3 text-xs text-slate-500">No signup needed to try. Email login unlocks saving & sync.</p>
          </div>

          {/* Phone mockup */}
          <div className="mx-auto w-full max-w-[420px]">
            <div className="mx-auto w-[320px] sm:w-[360px] aspect-[9/19] rounded-[2.2rem] border border-slate-300 bg-white shadow-2xl relative overflow-hidden">
              <div className="absolute inset-x-10 top-2 h-6 rounded-full bg-slate-200"/>
              <div className="absolute inset-0 pt-8">
                {/* Mock deck card */}
                <div className="mx-auto mt-6 w-[90%] rounded-2xl border border-slate-200 bg-white p-4 shadow-md">
                  <div className="flex items-center gap-2 text-[10px] text-slate-500">
                    <span className="inline-flex items-center gap-1"><Brain className="h-3 w-3"/>cs.LG</span>
                    <span>•</span>
                    <span>Published 2d ago</span>
                  </div>
                  <h3 className="mt-2 line-clamp-2 text-base font-semibold">Scaling Laws for Tiny Models in Noisy Environments</h3>
                  <p className="mt-1 line-clamp-3 text-sm text-slate-600">
                    We investigate sample‑efficient training under harsh noise regimes and present a simple recipe that closes the gap to large‑scale baselines…
                  </p>
                  <p className="mt-2 text-[12px] text-slate-500">A. Researcher, B. Scientist, +2</p>
                </div>
                {/* Bottom actions */}
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <div className="flex items-center justify-center gap-6">
                    <button className="h-14 w-14 rounded-full border border-slate-300 bg-white shadow-md active:scale-95" aria-label="Skip">
                      <Shield className="mx-auto h-6 w-6" />
                    </button>
                    <button className="h-16 w-16 rounded-full bg-slate-900 text-white shadow-lg active:scale-95" aria-label="Hot save">
                      <Flame className="mx-auto h-7 w-7" />
                    </button>
                    <button className="h-14 w-14 rounded-full border border-slate-300 bg-white shadow-md active:scale-95" aria-label="Bookmark">
                      <Bookmark className="mx-auto h-6 w-6" />
                    </button>
                  </div>
                  <p className="mt-3 text-center text-[11px] text-slate-500">10 Hot saves/day free • Unlimited skips</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Social proof / quick ticks */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm text-slate-700">
          {[
            { icon: <Zap className="h-4 w-4" />, t: "Fast mobile triage" },
            { icon: <Sparkles className="h-4 w-4" />, t: "Seed papers or categories" },
            { icon: <Flame className="h-4 w-4" />, t: "Save what matters (10/day free)" },
          ].map((x, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
              <span className="text-slate-600">{x.icon}</span>
              <span>{x.t}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Everything you need to keep up</h2>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <FeatureCard icon={<Flame className="h-5 w-5" />} title="Swipe to save">
            Right = Hot (save), Left = Skip, Bookmark for later. Keyboard optional; designed for thumbs.
          </FeatureCard>
          <FeatureCard icon={<Brain className="h-5 w-5" />} title="Seed‑aware deck">
            Paste up to 5 arXiv IDs or upload PDFs to tailor your deck instantly—no signup required.
          </FeatureCard>
          <FeatureCard icon={<Bookmark className="h-5 w-5" />} title="Read when ready">
            Open the PDF or preview the first page without leaving your deck.
          </FeatureCard>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">How it works</h2>
        <ol className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Step n={1} title="Pick a field or seeds" desc="Choose categories like cs.LG or paste up to 5 arXiv links." />
          <Step n={2} title="Swipe your daily deck" desc="Ten Hot saves per day are free. Skips are unlimited." />
          <Step n={3} title="Log in to sync" desc="Email magic link to keep your saved papers across devices." />
        </ol>
        <div className="mt-6">
          <Link href="/try" className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-white font-semibold shadow hover:bg-slate-800">
            Start now <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Pricing teaser */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid md:grid-cols-2 gap-6 items-center">
            <div>
              <h3 className="text-xl font-bold">Free to start, simple to upgrade</h3>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                <li className="flex items-start gap-2"><CheckCircle className="mt-0.5 h-4 w-4 text-emerald-500"/> 10 Hot saves/day • Unlimited skips</li>
                <li className="flex items-start gap-2"><CheckCircle className="mt-0.5 h-4 w-4 text-emerald-500"/> Seed‑based decks • Category decks</li>
                <li className="flex items-start gap-2"><CheckCircle className="mt-0.5 h-4 w-4 text-emerald-500"/> First‑page preview</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 p-5">
              <p className="text-2xl font-extrabold">Pro <span className="text-base font-semibold text-slate-500">(coming soon)</span></p>
              <p className="mt-1 text-sm text-slate-600">Unlimited saves, faster previews, alerts & integrations.</p>
              <Link href="/try" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-white font-semibold shadow hover:bg-slate-800">Try free</Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">FAQ</h2>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Faq q="Do I need an account to try it?" a="No. You can try a seed or category deck right away. We'll only ask you to log in if you want to save (Hot) a paper."/>
          <Faq q="What counts toward the daily limit?" a="Right‑swiping Hot counts toward your 10/day free saves. Skips are unlimited. Bookmarks may be limited in future."/>
          <Faq q="Where do papers come from?" a="Metadata is fetched from arXiv. PDFs are opened on arXiv; we don't re‑host full papers."/>
          <Faq q="Will it work on desktop?" a="Yes. It's mobile‑first but responsive."/>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/70">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 text-sm text-slate-600">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p>© {new Date().getFullYear()} PaperSwipe • Built for fast research triage</p>
            <p className="max-w-[680px] text-xs leading-relaxed">
              This product uses the arXiv API but is not endorsed by arXiv. All rights to papers remain with their authors and publishers.
            </p>
          </div>
        </div>
      </footer>
    </main>
  );
}

function FeatureCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 text-slate-700">
        <span>{icon}</span>
        <h3 className="font-semibold">{title}</h3>
      </div>
      <p className="mt-2 text-sm text-slate-600">{children}</p>
    </div>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-white text-xs font-bold">{n}</div>
        <h3 className="font-semibold">{title}</h3>
      </div>
      <p className="mt-2 text-sm text-slate-600">{desc}</p>
    </li>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="font-semibold">{q}</h3>
      <p className="mt-2 text-sm text-slate-600">{a}</p>
    </div>
  );
}
