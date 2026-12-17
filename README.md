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

### Prerequisites

- Node.js 22 and [pnpm](https://pnpm.io)
- A [Supabase](https://supabase.com) project (the free tier is fine), or a local one via the [Supabase CLI](https://supabase.com/docs/guides/cli)

### 1. Install

```bash
git clone https://github.com/Wojak27/paperswipe.git
cd paperswipe
pnpm install
```

### 2. Set up the database

Apply the migrations in `supabase/migrations/` with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

To run Supabase locally instead, use `supabase start`, which applies the migrations automatically.

### 3. Configure

```bash
cp .env.example .env.local
```

Fill in at least the **Required** section: your Supabase URL, the anon and service-role keys, `NEXT_PUBLIC_APP_URL` and a `CRON_SECRET` (`openssl rand -hex 32`). Payments, email, AI and analytics are optional; leave them empty to turn those features off.

### 4. Run

```bash
pnpm dev        # http://localhost:3000
```

For production, use `pnpm build && pnpm start`, or deploy to [Vercel](https://vercel.com).

### 5. Make yourself an admin

Sign up in the app, then run this in the Supabase SQL editor:

```sql
INSERT INTO admin_emails (email) VALUES ('you@example.com') ON CONFLICT DO NOTHING;
UPDATE profiles SET role = 'admin', subscription_tier = 'pro'
WHERE user_id = (SELECT id FROM auth.users WHERE email = 'you@example.com');
```

### Background jobs

[`vercel.json`](vercel.json) schedules the maintenance jobs on Vercel. Anywhere else, call them from any scheduler (cron, GitHub Actions, and so on) with your `CRON_SECRET`:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/jobs/update-stats   # daily
curl -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/jobs/cleanup-works  # daily
```

The `blog-*` jobs power the paperswipe.co blog and are optional.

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
