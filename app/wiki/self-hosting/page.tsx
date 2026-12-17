import type { Metadata } from "next";
import Link from "next/link";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Self-Hosting Setup",
  description:
    "Run your own PaperSwipe instance: install, create the Supabase database, configure environment variables and authentication, and sign in.",
};

export default function SelfHostingPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Self-Hosting Setup</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        PaperSwipe&rsquo;s source code is available, so you can run your own instance for yourself, your lab or your
        institution. This guide takes you from a fresh clone to a working app in about 15 minutes.
      </p>

      <h2>What you need</h2>
      <ul>
        <li><strong>Node.js 22</strong> and <strong>pnpm</strong></li>
        <li>The <strong>Supabase CLI</strong> (<code>brew install supabase/tap/supabase</code>)</li>
        <li>A <strong>Supabase project</strong>: hosted on supabase.com (the free tier works), or local in Docker</li>
        <li><strong>Git</strong>: the build stamps the offline cache with the commit hash</li>
      </ul>

      <h2>1. Clone and install</h2>
      <pre><code>{`git clone https://github.com/Wojak27/paperswipe.git
cd paperswipe
pnpm install`}</code></pre>

      <h2>2. Create the database</h2>
      <p>
        The whole schema lives in <code>supabase/migrations/</code>: tables, row-level-security policies, functions
        and storage buckets. The migrations run cleanly on an empty database.
      </p>
      <h3>Hosted Supabase</h3>
      <pre><code>{`supabase login
supabase link --project-ref <your-project-ref>
supabase db push`}</code></pre>
      <p>
        Your project ref is the subdomain in your project URL (<code>https://&lt;ref&gt;.supabase.co</code>).
      </p>
      <h3>Local Supabase (Docker)</h3>
      <pre><code>{`supabase start    # applies the migrations automatically
supabase status   # prints the local URL and keys`}</code></pre>
      <p>
        The local API runs at <code>http://127.0.0.1:54321</code>, Studio at <code>http://127.0.0.1:54323</code>, and
        sign-in emails land in the mail viewer at <code>http://127.0.0.1:54324</code>.
      </p>
      <blockquote>
        Don&rsquo;t run the SQL files in <code>supabase/fixes/</code>. They are historical one-off fixes that the
        migrations already cover.
      </blockquote>

      <h2>3. Configure environment variables</h2>
      <pre><code>cp .env.example .env.local</code></pre>
      <p>Fill in the five required values:</p>
      <table>
        <thead>
          <tr><th>Variable</th><th>Value</th></tr>
        </thead>
        <tbody>
          <tr><td><code>NEXT_PUBLIC_SUPABASE_URL</code></td><td>Project Settings → API (local: <code>supabase status</code>)</td></tr>
          <tr><td><code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code></td><td>the <code>anon</code> / publishable key</td></tr>
          <tr><td><code>SUPABASE_SERVICE_ROLE_KEY</code></td><td>the <code>service_role</code> / secret key (server-only)</td></tr>
          <tr><td><code>NEXT_PUBLIC_APP_URL</code></td><td><code>http://localhost:3000</code> for local development</td></tr>
          <tr><td><code>CRON_SECRET</code></td><td>a random string: <code>openssl rand -hex 32</code></td></tr>
        </tbody>
      </table>
      <p>
        Everything else is optional, and features whose variables are empty are switched off. See the{" "}
        <Link href="/wiki/configuration">Configuration Reference</Link> for the full list.
      </p>

      <h2>4. Configure sign-in</h2>
      <p>PaperSwipe signs users in with an email magic link or code, and optionally with Google or Microsoft.</p>
      <ol>
        <li>
          <strong>Authentication → URL Configuration</strong>: set the <em>Site URL</em> to your app URL and add{" "}
          <code>http://localhost:3000/**</code> (and later <code>https://your-domain/**</code>) to the{" "}
          <em>Redirect URLs</em>.
        </li>
        <li>
          <strong>Authentication → SMTP Settings</strong>: Supabase&rsquo;s built-in mailer only sends a few emails per
          hour. For real users, connect an SMTP provider such as Resend, Postmark or SES.
        </li>
        <li>
          <strong>Authentication → Email Templates</strong> <em>(optional)</em>: use the branded templates in{" "}
          <code>email-templates/</code>.
        </li>
        <li>
          <strong>Authentication → Providers</strong> <em>(optional)</em>: enable Google and/or Azure (Microsoft). The
          OAuth callback URL is <code>https://&lt;ref&gt;.supabase.co/auth/v1/callback</code>.
        </li>
      </ol>
      <p>
        A local Supabase is preconfigured for <code>http://127.0.0.1:3000</code> in <code>supabase/config.toml</code>,
        so open the app at that address when developing locally.
      </p>

      <h2>5. Start the app</h2>
      <pre><code>pnpm dev</code></pre>
      <p>
        Open the app, sign in with your email, choose a few topics and start swiping. Papers are fetched live from
        OpenAlex, so a brand-new database works without any import step.
      </p>

      <h2>6. Make yourself an admin</h2>
      <p>After signing in once, run this in the Supabase SQL Editor:</p>
      <pre><code>{`INSERT INTO admin_emails (email) VALUES ('you@example.com') ON CONFLICT DO NOTHING;

UPDATE profiles SET role = 'admin', subscription_tier = 'pro'
WHERE user_id = (SELECT id FROM auth.users WHERE email = 'you@example.com');`}</code></pre>
      <p>
        This unlocks the <code>/admin</code> dashboard. Anyone who later signs up with an email listed in{" "}
        <code>admin_emails</code> becomes an admin automatically.
      </p>

      <h2>Next steps</h2>
      <ul>
        <li><Link href="/wiki/ai-providers">Turn on the AI features</Link> with a hosted API or a local model</li>
        <li><Link href="/wiki/deployment">Deploy to production</Link> and schedule background jobs</li>
      </ul>

      <h2>Troubleshooting</h2>
      <table>
        <thead>
          <tr><th>Problem</th><th>Fix</th></tr>
        </thead>
        <tbody>
          <tr><td>&ldquo;Redirect URL not allowed&rdquo; after clicking the magic link</td><td>Add your app URL with <code>{"/**"}</code> to the Supabase Redirect URLs</td></tr>
          <tr><td>The sign-in email never arrives</td><td>Configure SMTP. Locally, check <code>http://127.0.0.1:54324</code></td></tr>
          <tr><td><code>supabase db push</code> asks to repair migration history</td><td>The linked project already has a different schema; use a fresh project</td></tr>
          <tr><td>AI chat says the provider isn&rsquo;t configured</td><td>See <Link href="/wiki/ai-providers">AI Providers</Link></td></tr>
        </tbody>
      </table>

      <WikiPagination slug="self-hosting" />
    </article>
  );
}
