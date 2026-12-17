import type { Metadata } from "next";
import Link from "next/link";
import { WikiPagination } from "../wiki-pagination";

export const metadata: Metadata = {
  title: "Configuration Reference",
  description: "Every PaperSwipe environment variable, what it does, and what happens when it is left empty.",
};

const groups: { title: string; note?: string; vars: [string, string][] }[] = [
  {
    title: "Required",
    vars: [
      ["NEXT_PUBLIC_SUPABASE_URL", "Your Supabase project URL."],
      ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "Public anon / publishable key. It's safe in the browser because row-level security protects the data."],
      ["SUPABASE_SERVICE_ROLE_KEY", "Service-role / secret key. It bypasses row-level security, so it is used only on the server. Never expose it."],
      ["NEXT_PUBLIC_APP_URL", "Public URL of your instance, used in emails, redirects and Stripe return URLs."],
      ["CRON_SECRET", "Shared secret for /api/jobs/*. Callers send Authorization: Bearer <CRON_SECRET>."],
    ],
  },
  {
    title: "AI",
    note: "See AI Providers & Local Models for how these combine.",
    vars: [
      ["AI_PROVIDER", "gemini, openai, anthropic, openrouter, groq, mistral, deepseek, together, ollama, lmstudio, llamacpp, vllm or custom."],
      ["AI_MODEL", "Model name for that provider. Leave it empty to use the provider's default."],
      ["AI_BASE_URL", "Overrides the endpoint. Required for custom."],
      ["AI_API_KEY", "Generic key, used when the provider-specific key is not set."],
      ["AI_TOOLS", "Set to off for models without tool calling: search results go into the prompt instead."],
      ["AI_TIMEOUT_MS", "Request timeout (default 120000 for hosted, 300000 for local)."],
      ["AI_<TASK>_PROVIDER / _MODEL / _BASE_URL", "Per-task overrides, where the task is CHAT, SUMMARIZE, SEED or EMAIL."],
      ["GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, MISTRAL_API_KEY, DEEPSEEK_API_KEY, TOGETHER_API_KEY", "Provider keys. Set only the ones you use."],
    ],
  },
  {
    title: "Text-to-speech",
    vars: [
      ["TTS_PROVIDER", "gemini (default), openai (any OpenAI-compatible speech server) or none."],
      ["TTS_BASE_URL / TTS_API_KEY", "Endpoint and key for the openai provider, e.g. a local Kokoro-FastAPI server."],
      ["TTS_MODEL / TTS_VOICE", "Model and voice names, if you want something other than the defaults."],
    ],
  },
  {
    title: "Payments (Stripe)",
    note: "Without these, there is no upgrade flow and everyone stays on the free tier.",
    vars: [
      ["STRIPE_SECRET_KEY", "Stripe API secret key."],
      ["STRIPE_WEBHOOK_SECRET", "Signing secret of the /api/stripe/webhook endpoint."],
      ["STRIPE_BETA_LIFETIME_PRICE_ID", "Price ID of the recurring Pro plan."],
    ],
  },
  {
    title: "Email (Resend)",
    note: "Sign-in emails come from Supabase. These are for app-sent emails and campaigns.",
    vars: [
      ["RESEND_API_KEY", "Resend API key."],
      ["RESEND_FROM_EMAIL / RESEND_FROM_NAME", "Sender address (on a verified domain) and display name."],
      ["RESEND_WEBHOOK_SECRET", "Optional: verifies delivery and open events sent to /api/webhooks/resend."],
    ],
  },
  {
    title: "Paper sources",
    vars: [
      ["OPENALEX_EMAIL", "Contact email for the OpenAlex polite pool (faster, more reliable)."],
      ["OPENALEX_API_KEY", "Optional OpenAlex premium key."],
      ["CORE_API_KEY", "CORE API key for finding more open-access PDFs."],
    ],
  },
  {
    title: "Analytics & SEO",
    vars: [
      ["NEXT_PUBLIC_CLARITY_ID", "Microsoft Clarity project ID. Leave it empty to disable."],
      ["NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION", "Google Search Console verification token."],
    ],
  },
];

export default function ConfigurationPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <h1 className="text-3xl font-bold mb-2">Configuration Reference</h1>
      <p className="text-muted-foreground text-base mt-0 mb-8">
        PaperSwipe is configured entirely through environment variables. Locally they go in <code>.env.local</code>;
        in production, put them in your host&rsquo;s settings. The annotated template is{" "}
        <code>.env.example</code>. Any optional feature whose variables are empty is switched off.
      </p>

      {groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          {g.note && <p>{g.note}</p>}
          <table>
            <thead>
              <tr><th>Variable</th><th>Purpose</th></tr>
            </thead>
            <tbody>
              {g.vars.map(([name, purpose]) => (
                <tr key={name}>
                  <td><code className="break-all">{name}</code></td>
                  <td>{purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}

      <h2>Security notes</h2>
      <ul>
        <li>Only variables starting with <code>NEXT_PUBLIC_</code> reach the browser. Never put a secret in one.</li>
        <li><code>.env*</code> files are gitignored (except <code>.env.example</code>). Keep it that way.</li>
        <li>If a key is ever committed or leaked, rotate it with the provider. Deleting it from the code isn&rsquo;t enough.</li>
      </ul>
      <p>
        Next: <Link href="/wiki/ai-providers">AI Providers &amp; Local Models</Link>.
      </p>

      <WikiPagination slug="configuration" />
    </article>
  );
}
