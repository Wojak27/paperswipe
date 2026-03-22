import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Mail, MessageSquare } from "lucide-react";

export const metadata: Metadata = {
  title: "Contact - PaperSwipe",
  description:
    "Get in touch with the PaperSwipe team. Join our Reddit community r/PaperSwipe to share feedback, request features, and connect with fellow researchers.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact - PaperSwipe",
    description:
      "Reach out to the PaperSwipe team or join our r/PaperSwipe Reddit community.",
  },
};

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-background">
      <article className="max-w-2xl mx-auto px-4 py-8 md:py-16 sm:px-6">
        <h1 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
          Get in touch
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed mb-10">
          We'd love to hear from you — whether it's a bug report, feature
          request, or just to say hi.
        </p>

        <div className="space-y-8">
          {/* Discord */}
          <section className="rounded-xl border border-border p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <svg className="w-5 h-5 text-indigo-500" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.031.055a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground mb-1">
                  Discord
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                  Join our Discord server to chat with the team, get help, and
                  connect with other researchers in real time.
                </p>
                <a
                  href="https://discord.gg/bCz5aFwP2z"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-indigo-500 dark:text-indigo-400 hover:underline"
                >
                  Join Discord
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>

          {/* Reddit Community */}
          <section className="rounded-xl border border-border p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-orange-500" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground mb-1">
                  r/PaperSwipe Community
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                  Our Reddit community is the best place to share feedback,
                  suggest features, report bugs, and connect with other
                  researchers using PaperSwipe. We read every post and reply
                  regularly.
                </p>
                <a
                  href="https://www.reddit.com/r/PaperSwipe/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline"
                >
                  Join r/PaperSwipe
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>

          {/* Email */}
          <section className="rounded-xl border border-border p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-teal-600/10 flex items-center justify-center">
                <Mail className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground mb-1">
                  Email us
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                  For anything that doesn't fit a public post — account issues,
                  partnership inquiries, or private feedback — drop us an email.
                </p>
                <a
                  href="mailto:help@paperswipe.co"
                  className="inline-flex items-center gap-2 text-sm font-medium text-teal-600 dark:text-teal-400 hover:underline"
                >
                  help@paperswipe.co
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>
          </section>
        </div>

        <hr className="my-12 border-border" />

        <div className="text-center">
          <p className="text-muted-foreground mb-4">
            Ready to discover your next paper?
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
