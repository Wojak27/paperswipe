import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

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
            <h2 className="text-xl font-semibold mb-4">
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
            <h2 className="text-xl font-semibold mb-4">
              Common Technical Reasons
            </h2>
            <ul className="space-y-4 text-sm">
              <li>
                <h3 className="font-medium text-foreground">CORS Restrictions</h3>
                <p className="text-muted-foreground mt-1">
                  Browser security prevents websites from loading resources from different domains.
                  Many publishers don&apos;t allow their PDFs to be embedded on other sites.
                </p>
              </li>
              <li>
                <h3 className="font-medium text-foreground">Bot Protection</h3>
                <p className="text-muted-foreground mt-1">
                  Services like Cloudflare block automated access. When our servers try to fetch
                  a PDF, these systems may reject the request.
                </p>
              </li>
              <li>
                <h3 className="font-medium text-foreground">Rate Limiting</h3>
                <p className="text-muted-foreground mt-1">
                  Publishers limit requests from a single source. High traffic can trigger
                  temporary blocks.
                </p>
              </li>
              <li>
                <h3 className="font-medium text-foreground">Paywall or Institutional Access</h3>
                <p className="text-muted-foreground mt-1">
                  Some papers require institutional login or purchase. The metadata may be public,
                  but the PDF is not.
                </p>
              </li>
            </ul>
          </section>

          {/* Section 3: Field differences */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">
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

          {/* Section 4: Verified Sources */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">
              PDF Source Compatibility
            </h2>
            <p className="text-muted-foreground leading-relaxed mb-4">
              We&apos;ve tested PDF loading from various academic sources. Here&apos;s what works:
            </p>

            {/* Working sources table */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-green-600 dark:text-green-400 uppercase tracking-wide mb-3">
                Verified Working
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 pr-4 font-medium text-foreground">Source</th>
                      <th className="text-left py-2 font-medium text-foreground">Fields</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted-foreground">
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">arXiv.org</td>
                      <td className="py-2">Physics, Math, Computer Science, Economics</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">bioRxiv / medRxiv</td>
                      <td className="py-2">Biology, Medicine, Life Sciences</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">CVF Open Access</td>
                      <td className="py-2">CVPR, ICCV, WACV (Computer Vision)</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">PLOS Journals</td>
                      <td className="py-2">Biology, Medicine, Science (Open Access)</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">Frontiers</td>
                      <td className="py-2">Multidisciplinary (Open Access)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-foreground">PeerJ</td>
                      <td className="py-2">Life Sciences, Computer Science</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Blocked sources table */}
            <div>
              <h3 className="text-sm font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wide mb-3">
                Open Access but Blocked
              </h3>
              <p className="text-xs text-muted-foreground mb-3">
                These sources publish open access content but block automated PDF loading.
                Use the &quot;View on Publisher Site&quot; button to access these papers directly.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 pr-4 font-medium text-foreground">Source</th>
                      <th className="text-left py-2 font-medium text-foreground">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted-foreground">
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">PubMed Central</td>
                      <td className="py-2">Cloudflare bot protection</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">MDPI</td>
                      <td className="py-2">Server-side request blocking</td>
                    </tr>
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4 font-medium text-foreground">Springer Open</td>
                      <td className="py-2">Redirect-based protection</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-medium text-foreground">IEEE Xplore</td>
                      <td className="py-2">CAPTCHA / bot protection</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Section 5: What you can do */}
          <section className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-xl font-semibold mb-4">
              What You Can Do
            </h2>
            <ul className="space-y-3 text-sm">
              <li>
                <span className="font-medium text-foreground">Use the &quot;View on Publisher Site&quot; button</span>
                <span className="text-muted-foreground"> — opens the paper directly on the publisher&apos;s website.</span>
              </li>
              <li>
                <span className="font-medium text-foreground">Check for preprint versions</span>
                <span className="text-muted-foreground"> — many papers have free versions on arXiv or institutional repositories.</span>
              </li>
              <li>
                <span className="font-medium text-foreground">Use your institution&apos;s access</span>
                <span className="text-muted-foreground"> — university library access or VPN can unlock paywalled papers.</span>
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
            href="/console/deck"
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-lg font-medium hover:bg-primary/90 transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    </div>
  );
}
