<div align="center">

<img src="public/icon-192.png" alt="PaperSwipe" width="96" height="96" />

# PaperSwipe

**Discover research papers by swiping.**

A mobile-first web app for keeping up with the literature: swipe through papers matched to your interests, save the good ones, read and annotate PDFs, and organise everything into collections.

[Live app](https://paperswipe.co) · [Self-hosting](#self-hosting) · [AI providers](#ai-providers) · [Contributing](#contributing)

<a href="https://buymeacoffee.com/wojaczek27"><img src="https://img.shields.io/badge/Buy%20me%20a%20coffee-support%20the%20project-FFDD00?logo=buymeacoffee&logoColor=black" alt="Buy me a coffee" /></a>

</div>

---

## Features

- **Swipe deck**: papers from arXiv, bioRxiv, medRxiv and OpenAlex (470M+ works), ranked by your topics, authors and reading history
- **Decks**: focused stacks built from a conference, an author or a search query
- **24-hour review queue**: saved papers come back for a decision so your reading list doesn't go stale
- **Collections**: group papers by project, experiment or thesis chapter
- **PDF reader**: inline reading, highlights, drawing on figures, and reading-progress tracking
- **Markdown notes**: notes per paper and per collection, with inline paper references
- **Citation graph**: explore how the papers in a collection connect
- **AI research assistant**: chat with a paper or a whole collection, with page-level citations. It works with hosted APIs or **local models** (Ollama, LM Studio, llama.cpp, vLLM)
- **Sharing and export**: public reading lists, Zotero and BibTeX export
- **Browser extension**: save papers to your collections from any page ([`extension/`](extension/))
- **Installable PWA** that works well on phones

## Tech stack

| | |
|---|---|
| Framework | [Next.js 14](https://nextjs.org) (App Router), TypeScript |
| Database and auth | [Supabase](https://supabase.com) (Postgres with row-level security, Auth, Storage) |
| UI | Tailwind CSS, shadcn/ui, Zustand |
| PDF | pdf.js |
| Payments (optional) | Stripe |
| Email (optional) | Resend |
| AI (optional) | Gemini, OpenAI, Anthropic, OpenRouter, Groq, Mistral, DeepSeek, Together, or any local OpenAI-compatible server |

## Self-hosting

This section takes you from a fresh clone to a working instance. You can run everything locally first (steps 1–6), then deploy (step 7). The full docs, with more detail, are on the site under [Self-hosting](https://paperswipe.co/wiki/self-hosting).

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| [Node.js](https://nodejs.org) | 22 | e.g. `nvm install 22` |
| [pnpm](https://pnpm.io) | 9+ | `corepack enable` or `npm i -g pnpm` |
| [Supabase CLI](https://supabase.com/docs/guides/cli) | 2.x | `brew install supabase/tap/supabase` |
| [Docker](https://www.docker.com) | any recent | only for a local Supabase |
| Git | | the build stamps the service worker with the commit SHA |

You also need **a Supabase project**. Either create one at [supabase.com](https://supabase.com) (the free tier is enough) or run Supabase locally with Docker. Both options are covered below.

### 1. Clone and install

```bash
git clone https://github.com/Wojak27/paperswipe.git
cd paperswipe
pnpm install
```

### 2. Create the database

All schema, row-level-security policies, functions and storage buckets live in [`supabase/migrations/`](supabase/migrations). Apply them in order. They run cleanly on an empty database.

**Option A: hosted Supabase (recommended)**

```bash
supabase login
supabase link --project-ref <your-project-ref>   # from the project URL: https://<ref>.supabase.co
supabase db push                                  # applies every migration
```

**Option B: local Supabase in Docker**

```bash
supabase start      # starts Postgres, Auth and Storage, and applies the migrations
supabase status     # prints the local API URL and keys you need in step 3
```

The local stack runs at `http://127.0.0.1:54321`, and sign-in emails go to the local mail viewer at `http://127.0.0.1:54324`.

> Don't run the SQL in `supabase/fixes/` or the root-level `*.sql` files. They are one-off historical fixes, already covered by the migrations.

### 3. Configure environment variables

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in the **required** values:

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard: **Project Settings → API** (local: `supabase status`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page: the `anon` / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | same page: the `service_role` / secret key. **Server-only, never expose it** |
| `NEXT_PUBLIC_APP_URL` | where the app runs: `http://localhost:3000` locally |
| `CRON_SECRET` | any long random string: `openssl rand -hex 32` |

Everything else is optional. A feature whose variables are empty is simply turned off:

| Feature | Variables | Without it |
|---|---|---|
| AI assistant, summaries, query generation | see [AI providers](#ai-providers) | AI features are unavailable |
| Read-aloud | `TTS_*` | the read-aloud button errors |
| Payments | `STRIPE_*` | no upgrade flow; everyone stays on the free tier |
| Transactional and campaign email | `RESEND_*` | no app-sent email (sign-in emails still come from Supabase) |
| Better OpenAlex rate limits | `OPENALEX_EMAIL`, `OPENALEX_API_KEY` | anonymous OpenAlex access, which is slower |
| Open-access PDF lookup via CORE | `CORE_API_KEY` | fewer PDFs found |
| Analytics and SEO | `NEXT_PUBLIC_CLARITY_ID`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | none |

### 4. Configure authentication in Supabase

PaperSwipe signs users in with an **email magic link or code**, and optionally with **Google** or **Microsoft**.

1. **Authentication → URL Configuration**
   - **Site URL**: your `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000`)
   - **Redirect URLs**: add `http://localhost:3000/**` and, later, `https://your-domain/**`
2. **Authentication → Email Templates** *(optional)*: paste the branded templates from [`email-templates/`](email-templates/README.md).
3. **Authentication → SMTP Settings** *(needed for real users)*: Supabase's built-in mailer only allows a few emails per hour. Plug in any SMTP provider (Resend, Postmark, SES, ...).
4. **Authentication → Providers** *(optional)*: enable **Google** and/or **Azure (Microsoft)** if you want those buttons to work. The callback URL to register with Google or Microsoft is `https://<ref>.supabase.co/auth/v1/callback`.

For a local Supabase, the URLs are preconfigured in [`supabase/config.toml`](supabase/config.toml) for `http://127.0.0.1:3000`. Open the app at that address, or add `http://localhost:3000` to `additional_redirect_urls`.

### 5. Start the app

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000), sign in with your email, pick a few topics and start swiping. Papers come live from [OpenAlex](https://openalex.org), so a fresh database works straight away, with no import step.

### 6. Make yourself an admin

Admins get the `/admin` dashboard (users, promo codes, logs, cron triggers). After you've signed in once, run this in the Supabase **SQL Editor** (local: `http://127.0.0.1:54323`, or `psql`):

```sql
INSERT INTO admin_emails (email) VALUES ('you@example.com') ON CONFLICT DO NOTHING;

UPDATE profiles SET role = 'admin', subscription_tier = 'pro'
WHERE user_id = (SELECT id FROM auth.users WHERE email = 'you@example.com');
```

Users who sign up later with an email listed in `admin_emails` become admins automatically.

### 7. Deploy

**Vercel (easiest)**

1. Import the repository in Vercel. It detects Next.js automatically.
2. Add the same environment variables as in `.env.local`, with `NEXT_PUBLIC_APP_URL` set to your production URL.
3. Deploy, then add `https://your-domain/**` to the Supabase redirect URLs (step 4).

Vercel runs the cron jobs in [`vercel.json`](vercel.json) automatically and sends your `CRON_SECRET` with each call. The `blog-*` jobs only matter for the paperswipe.co blog: remove them from `vercel.json` if you don't use them.

**Any Node.js host (VPS, Docker, ...)**

```bash
pnpm build
PORT=3000 pnpm start      # put it behind a reverse proxy (Caddy, nginx) for HTTPS
```

Then schedule the maintenance jobs with cron or any other scheduler:

```cron
0 5 * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/jobs/update-stats
0 3 * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/jobs/cleanup-works
```

### 8. Optional integrations

<details>
<summary><b>Stripe payments</b></summary>

1. In Stripe, create a product with a **recurring price** for the Pro plan, and put its ID in `STRIPE_BETA_LIFETIME_PRICE_ID`.
2. Set `STRIPE_SECRET_KEY`.
3. **Developers → Webhooks → Add endpoint**: `https://your-domain/api/stripe/webhook` with the events `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.payment_failed`. Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Enable the **Customer portal** (Settings → Billing → Customer portal) so users can manage their subscription.

To test locally, run `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
</details>

<details>
<summary><b>Resend email</b></summary>

1. Verify your sending domain in [Resend](https://resend.com) and set `RESEND_API_KEY`, `RESEND_FROM_EMAIL` and `RESEND_FROM_NAME`.
2. *(Optional, for delivery stats)* Add a webhook to `https://your-domain/api/webhooks/resend` for the `email.delivered`, `email.opened`, `email.clicked`, `email.bounced` and `email.complained` events, and set `RESEND_WEBHOOK_SECRET`.
</details>

<details>
<summary><b>Browser extension</b></summary>

The extension in [`extension/`](extension/) saves papers from any page into your collections.

1. In [`extension/lib/config.js`](extension/lib/config.js), set `DEV_MODE = false` and replace `https://paperswipe.co` with your URL.
2. In [`extension/manifest.json`](extension/manifest.json), add your domain to `host_permissions`.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the `extension/` folder.
</details>

### Troubleshooting

| Problem | Fix |
|---|---|
| Magic link opens the wrong site, or "redirect URL not allowed" | Add your app URL with `/**` to Supabase **Redirect URLs**, and check `NEXT_PUBLIC_APP_URL` |
| Sign-in email never arrives | Supabase's built-in mailer is rate-limited: configure SMTP (step 4). Locally, check `http://127.0.0.1:54324` |
| `401` from `/api/jobs/*` | The `Authorization: Bearer` header doesn't match `CRON_SECRET` |
| AI chat says the provider isn't configured | Set `AI_PROVIDER` plus that provider's key; for local engines, make sure the server is running |
| `supabase db push` asks to repair history | You linked a project that already has a different schema. Use a fresh project |
| Build fails at `generate-sw` | Run the build from a git checkout, or ignore the warning: it falls back to a timestamp |

## AI providers

Every AI feature (paper chat, collection agent, chat summaries, onboarding query generation, email personalisation and read-aloud) is configured through environment variables. If you set none of them, AI features use the built-in defaults when their keys are present.

**Use one provider for everything:**

```bash
AI_PROVIDER=openai          # gemini | openai | anthropic | openrouter | groq | mistral | deepseek | together
OPENAI_API_KEY=sk-...
AI_MODEL=gpt-4.1-mini       # optional, each provider has a default
```

**Run fully local with [Ollama](https://ollama.com):**

```bash
ollama pull llama3.1:8b

AI_PROVIDER=ollama          # also: lmstudio | llamacpp | vllm | custom
AI_MODEL=llama3.1:8b
# AI_BASE_URL=http://host.docker.internal:11434/v1   # if the app runs in Docker
# AI_TOOLS=off   # for small models without tool calling: search results go into the prompt instead
```

**Mix providers per task** with `AI_<TASK>_PROVIDER` and `AI_<TASK>_MODEL`, where the task is `CHAT`, `SUMMARIZE`, `SEED` or `EMAIL`. For example, you could use a strong hosted model for chat and a small local one for everything else.

**Read-aloud:** set `TTS_PROVIDER=gemini` (the default), `openai` or `none`. The `openai` option works with any OpenAI-compatible speech server, including local ones like [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) (`TTS_BASE_URL=http://localhost:8880/v1`).

[`.env.example`](.env.example) lists every option. Local engines need the app and the model server to be able to reach each other, so they're meant for self-hosted setups, not serverless deployments.

> The admin-only blog tooling in `lib/blog/` uses Gemini-specific features (Search grounding and image generation) and still needs `GEMINI_API_KEY`.

## Development

```bash
pnpm dev          # dev server
pnpm lint         # ESLint
pnpm test         # unit tests (Vitest)
pnpm build        # production build
```

| Path | What's there |
|---|---|
| `app/` | Pages and API routes (App Router) |
| `components/` | React components (`ui/` holds the shadcn/ui primitives) |
| `lib/` | Business logic: recommendations, quotas, paper sources, AI providers (`lib/ai`, `lib/llm`) |
| `supabase/migrations/` | Database schema and RLS policies |
| `extension/` | Browser extension |
| `tests/` | Unit and integration tests |

## Contributing

Issues and pull requests are welcome. For anything bigger than a small fix, please open an issue first so we can agree on the approach. Before you send a pull request, read [CONTRIBUTING.md](CONTRIBUTING.md): contributions are accepted under terms that let the project keep offering commercial licenses.

Please **don't report security vulnerabilities in public issues**. Report them privately through GitHub's [security advisory form](https://github.com/Wojak27/paperswipe/security/advisories/new).

## Support

If PaperSwipe saves you time, you can support its development:

<a href="https://buymeacoffee.com/wojaczek27"><img src="https://img.buymeacoffee.com/button-api/?text=Buy%20me%20a%20coffee&emoji=%E2%98%95&slug=wojaczek27&button_colour=FFDD00&font_colour=000000&font_family=Inter&outline_colour=000000&coffee_colour=ffffff" alt="Buy me a coffee" height="45" /></a>

## License

PaperSwipe is **source-available** under the [PolyForm Noncommercial License 1.0.0](LICENSE).

**Free** for any noncommercial use:
- personal use: your own reading, research, study and hobby projects
- universities, schools, public research institutes, charities and government institutions, however they're funded

**Commercial use needs a separate license.** That includes using PaperSwipe inside a company, offering it as a hosted or paid service, or building it into a commercial product. Email [contact@paperswipe.co](mailto:contact@paperswipe.co) to discuss terms.

If you're not sure whether your use counts as commercial, just ask.
