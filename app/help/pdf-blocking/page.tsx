import Link from 'next/link';
import { Shield, Server, Globe, Lock, ExternalLink, ArrowLeft } from 'lucide-react';

export const metadata = {
  title: 'Why PDF Previews May Be Blocked | PaperSwipe Help',
  description: 'Learn why some academic paper PDF previews cannot be displayed and how to access the full paper.',
};

export default function PDFBlockingHelpPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        {/* Back link */}
        <Link
          href="/faq"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to FAQ
        </Link>

        {/* Header */}
        <div className="mb-10">
          <h1 className="text-3xl font-bold text-foreground mb-4">
            Why Some PDF Previews Are Blocked
          </h1>
          <p className="text-lg text-muted-foreground">
            Sometimes you may see a message that the PDF preview cannot be displayed.
            Here&apos;s why this happens and what you can do about it.
          </p>
        </div>

        {/* Main content */}
        <div className="space-y-8">
          {/* Section 1: Overview */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-500" />
              The Short Answer
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Publishers and hosting services often block third-party applications (like PaperSwipe)
              from directly loading their PDFs. This is a security measure, not a bug in our app.
              You can always access the paper directly through the publisher&apos;s website.
            </p>
          </section>

          {/* Section 2: Technical reasons */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Server className="h-5 w-5 text-orange-500" />
              Common Technical Reasons
            </h2>
            <ul className="space-y-4">
              <li className="flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center">
                  <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">1</span>
                </div>
                <div>
                  <h3 className="font-medium text-foreground">CORS Restrictions</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Cross-Origin Resource Sharing (CORS) is a browser security feature that prevents
                    websites from loading resources from different domains. Many publishers don&apos;t
                    allow their PDFs to be embedded on other sites.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center">
                  <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">2</span>
                </div>
                <div>
                  <h3 className="font-medium text-foreground">Bot Protection (Cloudflare, etc.)</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Services like Cloudflare protect publisher websites from automated access.
                    When our servers try to fetch a PDF, these systems may block the request
                    because it doesn&apos;t come from a regular browser session.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center">
                  <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">3</span>
                </div>
                <div>
                  <h3 className="font-medium text-foreground">Rate Limiting</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Publishers limit how many requests can come from a single source to prevent
                    abuse. If too many users request PDFs from the same publisher, subsequent
                    requests may be temporarily blocked.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center">
                  <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">4</span>
                </div>
                <div>
                  <h3 className="font-medium text-foreground">Paywall or Institutional Access</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Some papers are behind paywalls and require institutional login or purchase.
                    Even if the paper metadata is publicly available, the full PDF may not be.
                  </p>
                </div>
              </li>
            </ul>
          </section>

          {/* Section 3: Field differences */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Globe className="h-5 w-5 text-amber-500" />
              Some Fields Are More Affected
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              PDF blocking happens more frequently in certain scientific disciplines due to
              different publishing cultures and business models:
            </p>
            <div className="space-y-3 text-sm">
              <div className="flex items-start gap-3 p-3 bg-red-50 dark:bg-red-950/30 rounded-lg">
                <div className="w-2 h-2 bg-red-500 rounded-full mt-1.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-foreground">More blocking:</span>
                  <span className="text-muted-foreground ml-1">
                    Medicine, Chemistry, Law, Business, Social Sciences - often published in
                    traditional subscription journals (Elsevier, Springer, Wiley)
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-green-50 dark:bg-green-950/30 rounded-lg">
                <div className="w-2 h-2 bg-green-500 rounded-full mt-1.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-foreground">Less blocking:</span>
                  <span className="text-muted-foreground ml-1">
                    Physics, Math, Computer Science, Economics - strong preprint culture
                    (arXiv, SSRN) means most papers have free versions
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: Open Access */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Globe className="h-5 w-5 text-green-500" />
              Open Access Papers Work Best
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              PDF previews work reliably for Open Access papers, especially those from:
            </p>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full" />
                <span className="text-foreground font-medium">arXiv.org</span>
                <span className="text-muted-foreground">- physics, math, CS preprints</span>
              </li>
              <li className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full" />
                <span className="text-foreground font-medium">bioRxiv / medRxiv</span>
                <span className="text-muted-foreground">- biology and medical preprints</span>
              </li>
              <li className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full" />
                <span className="text-foreground font-medium">PubMed Central</span>
                <span className="text-muted-foreground">- free full-text archive</span>
              </li>
              <li className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full" />
                <span className="text-foreground font-medium">Gold/Diamond OA journals</span>
                <span className="text-muted-foreground">- PLOS, eLife, PeerJ, etc.</span>
              </li>
            </ul>
          </section>

          {/* Section 5: What you can do */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Lock className="h-5 w-5 text-purple-500" />
              What You Can Do
            </h2>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <ExternalLink className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-foreground">Use the &quot;View on Publisher Site&quot; button</span>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    This opens the paper directly in the publisher&apos;s website where you can access or download the PDF.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <ExternalLink className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-foreground">Check for preprint versions</span>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Many papers have free preprint versions on arXiv or institutional repositories.
                    We show links to these when available.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <ExternalLink className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-medium text-foreground">Use your institution&apos;s access</span>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    If you&apos;re affiliated with a university, use their library access or VPN to download papers.
                  </p>
                </div>
              </li>
            </ul>
          </section>

          {/* Note */}
          <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
            <p className="text-sm text-blue-800 dark:text-blue-200">
              <strong>Note:</strong> We respect publishers&apos; access controls and do not attempt to bypass
              security measures. Our goal is to help you discover papers, and we provide direct links
              so you can access them through proper channels.
            </p>
          </div>
        </div>

        {/* Back to deck CTA */}
        <div className="mt-12 text-center">
          <Link
            href="/deck"
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-lg font-medium hover:bg-primary/90 transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    </div>
  );
}
