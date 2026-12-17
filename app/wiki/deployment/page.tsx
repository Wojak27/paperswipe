import type { Metadata } from "next";
import Link from "next/link";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Deploying to Production",
  description:
    "Deploy PaperSwipe to Vercel or any Node.js host, schedule background jobs, and connect Stripe, Resend and the browser extension.",
};

export default function DeploymentPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Deploying to Production</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        Once your instance works locally, put it online. PaperSwipe is a standard Next.js app, so it runs on Vercel or
        on any server with Node.js.
      </p>

      <h2>Option 1: Vercel</h2>
      <ol>
        <li>Import the repository in Vercel. The framework is detected automatically.</li>
        <li>
          Add your environment variables (Project → Settings → Environment Variables), with{" "}
          <code>NEXT_PUBLIC_APP_URL</code> set to your production URL.
        </li>
        <li>Deploy, then add <code>https://your-domain/**</code> to the Supabase Redirect URLs.</li>
      </ol>
      <p>
        Vercel runs the cron jobs defined in <code>vercel.json</code> and sends your <code>CRON_SECRET</code>{" "}
        automatically. The <code>blog-*</code> jobs only power the paperswipe.co blog, so remove them if you
        don&rsquo;t use it.
      </p>

      <h2>Option 2: Any Node.js host</h2>
      <pre><code>{`pnpm install --frozen-lockfile
pnpm build
PORT=3000 pnpm start`}</code></pre>
      <p>
        Run it under a process manager (systemd, pm2, or a container) behind a reverse proxy such as Caddy or nginx for
        HTTPS. A host like this can also reach a local model server, which Vercel can&rsquo;t. See{" "}
        <Link href="/wiki/ai-providers">AI Providers</Link>.
      </p>

      <h2>Background jobs</h2>
      <p>Outside Vercel, call the maintenance endpoints from cron or any other scheduler:</p>
      <pre><code>{`0 5 * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/jobs/update-stats
0 3 * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/jobs/cleanup-works`}</code></pre>
      <table>
        <thead>
          <tr><th>Job</th><th>What it does</th></tr>
        </thead>
        <tbody>
          <tr><td><code>update-stats</code></td><td>Recomputes paper popularity, the co-occurrence data used for recommendations, and author leaderboards</td></tr>
          <tr><td><code>cleanup-works</code></td><td>Deletes cached papers that nobody saved, added to a collection or annotated, plus their orphaned authors and topics</td></tr>
          <tr><td><code>blog-keywords</code>, <code>blog-generate</code></td><td>Optional automated blog; needs <code>GEMINI_API_KEY</code></td></tr>
        </tbody>
      </table>

      <h2>Stripe payments</h2>
      <ol>
        <li>Create a product with a recurring price for Pro, and set <code>STRIPE_BETA_LIFETIME_PRICE_ID</code>.</li>
        <li>Set <code>STRIPE_SECRET_KEY</code>.</li>
        <li>
          Add a webhook endpoint at <code>https://your-domain/api/stripe/webhook</code> with the events{" "}
          <code>checkout.session.completed</code>, <code>customer.subscription.updated</code>,{" "}
          <code>customer.subscription.deleted</code> and <code>invoice.payment_failed</code>. Put its signing secret in{" "}
          <code>STRIPE_WEBHOOK_SECRET</code>.
        </li>
        <li>Enable the Stripe Customer Portal so users can manage their subscription.</li>
      </ol>
      <p>
        To test locally, run <code>stripe listen --forward-to localhost:3000/api/stripe/webhook</code>.
      </p>

      <h2>Email with Resend</h2>
      <ol>
        <li>
          Verify your domain in Resend and set <code>RESEND_API_KEY</code>, <code>RESEND_FROM_EMAIL</code> and{" "}
          <code>RESEND_FROM_NAME</code>.
        </li>
        <li>
          <em>Optional:</em> to collect delivery stats, add a webhook at{" "}
          <code>https://your-domain/api/webhooks/resend</code> for the <code>email.*</code> events and set{" "}
          <code>RESEND_WEBHOOK_SECRET</code>.
        </li>
      </ol>
      <p>
        You can use the same Resend account as SMTP for Supabase sign-in emails (Authentication → SMTP Settings).
      </p>

      <h2>Browser extension</h2>
      <ol>
        <li>
          In <code>extension/lib/config.js</code>, set <code>DEV_MODE = false</code> and replace{" "}
          <code>https://paperswipe.co</code> with your URL.
        </li>
        <li>Add your domain to <code>host_permissions</code> in <code>extension/manifest.json</code>.</li>
        <li>
          In <code>chrome://extensions</code>, enable Developer mode, click <strong>Load unpacked</strong> and select
          the <code>extension/</code> folder.
        </li>
      </ol>

      <h2>Production checklist</h2>
      <ul>
        <li><code>NEXT_PUBLIC_APP_URL</code> is the production URL, and that URL is in the Supabase Redirect URLs</li>
        <li>SMTP is configured in Supabase, so sign-in emails aren&rsquo;t rate-limited</li>
        <li><code>CRON_SECRET</code> is long and random, and the jobs are scheduled</li>
        <li>The service-role key is set only in server-side environment variables</li>
        <li>Supabase backups are enabled (point-in-time recovery on paid plans)</li>
      </ul>

      <WikiPagination slug="deployment" />
    </article>
  );
}
