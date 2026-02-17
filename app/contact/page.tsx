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
            href="/deck"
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
