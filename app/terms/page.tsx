import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service',
  description: 'PaperSwipe Terms of Service. Read our terms and conditions for using the research paper discovery and organization platform.',
  alternates: {
    canonical: '/terms',
  },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-8 md:py-16">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground mb-8 inline-block">
          ← Back to home
        </Link>

        <h1 className="text-4xl font-bold mb-8">Terms of Service</h1>

        <div className="prose prose-gray dark:prose-invert max-w-none">
          <p className="text-muted-foreground">
            Last updated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </p>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">1. Acceptance of Terms</h2>
            <p className="text-muted-foreground mb-4">
              By accessing and using PaperSwipe ("the Service"), you accept and agree to be bound by these Terms of Service ("Terms").
              If you do not agree to these Terms, please do not use the Service.
            </p>
            <p className="text-muted-foreground mb-4">
              These Terms constitute a legally binding agreement between you and PaperSwipe. We reserve the right to update these Terms at any time.
              Continued use of the Service after changes constitutes acceptance of the modified Terms.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">2. Description of Service</h2>
            <p className="text-muted-foreground mb-4">
              PaperSwipe is a research paper discovery platform that helps users find and organize academic papers from arXiv.org.
              The Service includes:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>AI-powered paper recommendations and search</li>
              <li>Paper organization and project management</li>
              <li>PDF preview and storage features</li>
              <li>User accounts and authentication</li>
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">3. User Accounts</h2>
            <h3 className="text-xl font-medium mb-3 mt-6">3.1 Account Creation</h3>
            <p className="text-muted-foreground mb-4">
              To use certain features of the Service, you must create an account. You agree to:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>Provide accurate and complete information</li>
              <li>Maintain the security of your account credentials</li>
              <li>Notify us immediately of any unauthorized access</li>
              <li>Be responsible for all activities under your account</li>
            </ul>

            <h3 className="text-xl font-medium mb-3 mt-6">3.2 Account Termination</h3>
            <p className="text-muted-foreground mb-4">
              We reserve the right to suspend or terminate accounts that violate these Terms or engage in abusive behavior.
              You may delete your account at any time through your account settings.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">4. Acceptable Use</h2>
            <p className="text-muted-foreground mb-4">
              You agree not to:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>Use the Service for any illegal purpose or in violation of any laws</li>
              <li>Attempt to gain unauthorized access to the Service or its systems</li>
              <li>Interfere with or disrupt the Service or servers</li>
              <li>Use automated systems (bots, scrapers) without permission</li>
              <li>Violate the intellectual property rights of others</li>
              <li>Upload malicious code, viruses, or harmful content</li>
              <li>Harass, abuse, or harm other users</li>
              <li>Resell or commercially exploit the Service without authorization</li>
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">5. Intellectual Property</h2>
            <h3 className="text-xl font-medium mb-3 mt-6">5.1 Service Content</h3>
            <p className="text-muted-foreground mb-4">
              The Service, including its design, code, features, and branding, is owned by PaperSwipe and protected by
              intellectual property laws. You may not copy, modify, distribute, or reverse engineer any part of the Service.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">5.2 Research Papers</h3>
            <p className="text-muted-foreground mb-4">
              All research papers available through the Service are sourced from arXiv.org. Papers are subject to the
              licenses specified by their authors. PaperSwipe does not claim ownership of any research papers.
              This product uses the arXiv API but is not endorsed or certified by arXiv.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">5.3 User Content</h3>
            <p className="text-muted-foreground mb-4">
              You retain ownership of any content you upload (such as notes or annotations). By using the Service,
              you grant us a license to store and process your content to provide the Service.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">6. Subscription and Payment</h2>
            <h3 className="text-xl font-medium mb-3 mt-6">6.1 Free and Paid Tiers</h3>
            <p className="text-muted-foreground mb-4">
              PaperSwipe offers both free and paid subscription tiers. Free tier users have access to limited features
              as described on our pricing page. Paid subscribers ("Plus" tier) have access to additional features.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">6.2 Billing</h3>
            <p className="text-muted-foreground mb-4">
              Paid subscriptions are billed on a recurring basis (monthly or annually). You authorize us to charge your
              payment method for the applicable fees. Prices are subject to change with 30 days notice.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">6.3 Cancellation and Refunds</h3>
            <p className="text-muted-foreground mb-4">
              You may cancel your subscription at any time. Cancellation takes effect at the end of your current billing period.
              We do not provide refunds for partial billing periods, except as required by law.
            </p>
            <p className="text-muted-foreground mb-4">
              <strong>Swedish Consumer Rights:</strong> Under Swedish consumer protection law (Konsumentköplagen),
              you have the right to a 14-day withdrawal period for online purchases. Contact us to exercise this right.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">7. Privacy and Data Protection</h2>
            <p className="text-muted-foreground mb-4">
              Your use of the Service is subject to our <Link href="/privacy" className="underline hover:text-primary">Privacy Policy</Link>,
              which describes how we collect, use, and protect your personal data in compliance with GDPR and Swedish law.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">8. Disclaimers and Limitations of Liability</h2>
            <h3 className="text-xl font-medium mb-3 mt-6">8.1 Service Availability</h3>
            <p className="text-muted-foreground mb-4">
              The Service is provided "as is" and "as available" without warranties of any kind. We do not guarantee
              that the Service will be uninterrupted, error-free, or secure.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">8.2 Content Accuracy</h3>
            <p className="text-muted-foreground mb-4">
              We do not verify the accuracy, completeness, or quality of research papers or AI-generated recommendations.
              Users are responsible for evaluating content independently.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">8.3 Limitation of Liability</h3>
            <p className="text-muted-foreground mb-4">
              To the maximum extent permitted by law, PaperSwipe shall not be liable for any indirect, incidental,
              consequential, or punitive damages arising from your use of the Service. Our total liability shall not
              exceed the amount you paid us in the 12 months preceding the claim.
            </p>
            <p className="text-muted-foreground mb-4">
              <strong>Note:</strong> Nothing in these Terms limits our liability for fraud, gross negligence, or death/personal injury
              caused by our negligence, as such limitations may be prohibited by law.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">9. Indemnification</h2>
            <p className="text-muted-foreground mb-4">
              You agree to indemnify and hold PaperSwipe harmless from any claims, losses, damages, or expenses
              (including legal fees) arising from your violation of these Terms or your use of the Service.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">10. Governing Law and Dispute Resolution</h2>
            <h3 className="text-xl font-medium mb-3 mt-6">10.1 Governing Law</h3>
            <p className="text-muted-foreground mb-4">
              These Terms shall be governed by and construed in accordance with the laws of Sweden, without regard to
              its conflict of law provisions.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">10.2 Dispute Resolution</h3>
            <p className="text-muted-foreground mb-4">
              Any disputes arising from these Terms or your use of the Service shall be resolved through negotiations in good faith.
              If negotiations fail, disputes shall be resolved by the Swedish courts, with the Stockholm District Court
              (Stockholms tingsrätt) having exclusive jurisdiction.
            </p>
            <p className="text-muted-foreground mb-4">
              <strong>EU Consumer Protection:</strong> If you are a consumer in the EU, you may also have the right to use
              the European Commission's Online Dispute Resolution platform at{' '}
              <a href="https://ec.europa.eu/consumers/odr" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">
                ec.europa.eu/consumers/odr
              </a>.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">11. Third-Party Services</h2>
            <p className="text-muted-foreground mb-4">
              The Service integrates with third-party services including arXiv.org for research papers.
              Your use of these third-party services is subject to their respective terms and conditions.
              We are not responsible for the content, policies, or practices of third-party services.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">12. Changes to Terms</h2>
            <p className="text-muted-foreground mb-4">
              We reserve the right to modify these Terms at any time. We will notify users of material changes via email
              or through the Service. Your continued use after changes constitutes acceptance of the modified Terms.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">13. Severability</h2>
            <p className="text-muted-foreground mb-4">
              If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions shall
              continue in full force and effect.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">14. Contact Information</h2>
            <p className="text-muted-foreground mb-4">
              For questions about these Terms, write us a DM on our subreddit:
            </p>
            <p className="text-muted-foreground mb-4">
              <a href="https://www.reddit.com/r/PaperSwipe/" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">r/PaperSwipe</a>
            </p>
          </section>

          <section className="mt-8 pt-8 border-t border-border">
            <p className="text-sm text-muted-foreground">
              By using PaperSwipe, you acknowledge that you have read, understood, and agree to be bound by these Terms of Service.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
