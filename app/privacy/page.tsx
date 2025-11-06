import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy - PaperSwipe',
  description: 'Privacy Policy and Cookie Policy for PaperSwipe',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-16">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground mb-8 inline-block">
          ← Back to home
        </Link>

        <h1 className="text-4xl font-bold mb-8">Privacy Policy</h1>

        <div className="prose prose-gray dark:prose-invert max-w-none">
          <p className="text-muted-foreground">
            Last updated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </p>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Introduction</h2>
            <p className="text-muted-foreground mb-4">
              PaperSwipe ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy
              explains how we collect, use, and safeguard your information when you use our service.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Information We Collect</h2>

            <h3 className="text-xl font-medium mb-3 mt-6">Personal Information</h3>
            <p className="text-muted-foreground mb-4">
              When you sign up for PaperSwipe, we collect:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>Email address (for authentication and communication)</li>
              <li>User preferences and settings</li>
              <li>Papers you interact with (swipes, saves, projects)</li>
            </ul>

            <h3 className="text-xl font-medium mb-3 mt-6">Usage Information</h3>
            <p className="text-muted-foreground mb-4">
              We automatically collect certain information about your device and how you use PaperSwipe:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>Browser type and version</li>
              <li>Device information</li>
              <li>Pages visited and features used</li>
              <li>Time and date of visits</li>
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">How We Use Your Information</h2>
            <p className="text-muted-foreground mb-4">
              We use the collected information for the following purposes:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>To provide and maintain our service</li>
              <li>To authenticate your account</li>
              <li>To personalize your experience and provide recommendations</li>
              <li>To communicate with you about service updates</li>
              <li>To improve our service and develop new features</li>
              <li>To ensure the security and integrity of our platform</li>
            </ul>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Cookies and Tracking Technologies</h2>
            <p className="text-muted-foreground mb-4">
              We use cookies and similar tracking technologies to:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li><strong>Essential Cookies:</strong> Required for authentication and basic functionality</li>
              <li><strong>Preference Cookies:</strong> Remember your settings and preferences</li>
              <li><strong>Session Cookies:</strong> Maintain your login session</li>
            </ul>
            <p className="text-muted-foreground mb-4">
              You can control cookie settings through your browser preferences. Note that disabling
              essential cookies may affect the functionality of PaperSwipe.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Data Storage and Security</h2>
            <p className="text-muted-foreground mb-4">
              We implement appropriate technical and organizational security measures to protect your
              personal information. Your data is stored securely and encrypted both in transit and at rest.
            </p>
            <p className="text-muted-foreground mb-4">
              However, please note that no method of transmission over the internet or electronic storage
              is 100% secure. While we strive to protect your personal information, we cannot guarantee
              its absolute security.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Data Retention</h2>
            <p className="text-muted-foreground mb-4">
              We retain your personal information for as long as your account is active or as needed to
              provide you with our services. You may request deletion of your account and associated data
              at any time.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Your Rights (GDPR)</h2>
            <p className="text-muted-foreground mb-4">
              If you are located in the European Economic Area (EEA), you have certain data protection rights:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li><strong>Right to Access:</strong> Request a copy of your personal data</li>
              <li><strong>Right to Rectification:</strong> Request correction of inaccurate data</li>
              <li><strong>Right to Erasure:</strong> Request deletion of your data</li>
              <li><strong>Right to Restrict Processing:</strong> Request limitation on how we use your data</li>
              <li><strong>Right to Data Portability:</strong> Request transfer of your data to another service</li>
              <li><strong>Right to Object:</strong> Object to certain processing of your data</li>
              <li><strong>Right to Withdraw Consent:</strong> Withdraw consent at any time</li>
            </ul>
            <p className="text-muted-foreground mb-4">
              To exercise any of these rights, please contact us using the information below.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Third-Party Services</h2>
            <p className="text-muted-foreground mb-4">
              PaperSwipe integrates with the following third-party services:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li><strong>arXiv.org:</strong> For accessing research papers</li>
              <li><strong>Authentication Service:</strong> For secure user authentication</li>
            </ul>
            <p className="text-muted-foreground mb-4">
              These services have their own privacy policies. We encourage you to review them.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Children's Privacy</h2>
            <p className="text-muted-foreground mb-4">
              PaperSwipe is not intended for use by children under the age of 13. We do not knowingly
              collect personal information from children under 13. If you become aware that a child has
              provided us with personal information, please contact us.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Changes to This Privacy Policy</h2>
            <p className="text-muted-foreground mb-4">
              We may update this Privacy Policy from time to time. We will notify you of any changes by
              posting the new Privacy Policy on this page and updating the "Last updated" date.
            </p>
            <p className="text-muted-foreground mb-4">
              You are advised to review this Privacy Policy periodically for any changes. Changes to this
              Privacy Policy are effective when they are posted on this page.
            </p>
          </section>

          <section className="mt-8">
            <h2 className="text-2xl font-semibold mb-4">Contact Us</h2>
            <p className="text-muted-foreground mb-4">
              If you have any questions about this Privacy Policy or our data practices, please contact us at:
            </p>
            <p className="text-muted-foreground mb-4">
              Email: privacy@paperswipe.com
            </p>
          </section>

          <section className="mt-8 pt-8 border-t border-border">
            <h2 className="text-2xl font-semibold mb-4">Cookie Policy</h2>

            <h3 className="text-xl font-medium mb-3 mt-6">What Are Cookies?</h3>
            <p className="text-muted-foreground mb-4">
              Cookies are small text files that are placed on your device when you visit our website.
              They help us provide you with a better experience by remembering your preferences and
              understanding how you use our service.
            </p>

            <h3 className="text-xl font-medium mb-3 mt-6">Types of Cookies We Use</h3>

            <div className="mb-6">
              <h4 className="text-lg font-medium mb-2">Essential Cookies</h4>
              <p className="text-muted-foreground mb-2">
                These cookies are necessary for the website to function properly. They enable core
                functionality such as authentication and security features.
              </p>
              <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
                <li>Authentication tokens</li>
                <li>Session management</li>
                <li>Security tokens</li>
              </ul>
            </div>

            <div className="mb-6">
              <h4 className="text-lg font-medium mb-2">Preference Cookies</h4>
              <p className="text-muted-foreground mb-2">
                These cookies remember your choices and preferences to provide a more personalized experience.
              </p>
              <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
                <li>Language preferences</li>
                <li>Display settings</li>
                <li>Cookie consent preferences</li>
              </ul>
            </div>

            <h3 className="text-xl font-medium mb-3 mt-6">Managing Cookies</h3>
            <p className="text-muted-foreground mb-4">
              You can control and manage cookies in your browser settings. Please note that removing
              or blocking cookies may impact your user experience and some features may no longer be
              fully functional.
            </p>
            <p className="text-muted-foreground mb-4">
              Most browsers allow you to:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-muted-foreground mb-4">
              <li>View what cookies are stored and delete them individually</li>
              <li>Block third-party cookies</li>
              <li>Block cookies from specific sites</li>
              <li>Block all cookies</li>
              <li>Delete all cookies when you close your browser</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
