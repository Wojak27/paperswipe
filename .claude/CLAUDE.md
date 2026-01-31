# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

Always use pnpm instead of npm.

```bash
pnpm dev          # Start development server at localhost:3000
pnpm build        # Production build
pnpm lint         # Run ESLint
pnpm start        # Start production server
```

## Architecture Overview

**Tinder for arXiv** - A mobile-first PWA for discovering research papers through a Tinder-like swipe interface.

### Tech Stack
- **Framework**: Next.js 14 (App Router) with TypeScript
- **Database/Auth**: Supabase (PostgreSQL with Row-Level Security)
- **Styling**: Tailwind CSS with shadcn/ui components
- **State**: Zustand for global state
- **Payments**: Stripe
- **Deployment**: Vercel with cron jobs

### Key Directories
- `app/` - Next.js App Router pages and API routes
- `app/api/` - API endpoints (Edge + Serverless)
- `components/` - React components (ui/ contains shadcn/ui primitives)
- `lib/` - Utilities and business logic
- `lib/supabase/` - Supabase client/server configuration
- `supabase/migrations/` - Database schema migrations

### Data Flow
1. **Paper ingestion**: Cron jobs (`/api/jobs/ingest`) fetch from arXiv/bioRxiv/medRxiv
2. **Recommendation**: `lib/recs.ts` scores papers using term overlap, author/category matching, and recency
3. **Swipe deck**: `components/Deck.tsx` + `components/SwipeCard.tsx` handle the swipe UI
4. **Interactions**: Stored via `/api/interactions` with quota enforcement

### Database Tables
- `papers` - Paper metadata (publicly readable)
- `profiles` - User profiles with seed categories
- `interactions` - User swipe actions (hot/skip/bookmark)
- `user_quotas` - Daily quota tracking
- `daily_slates` - Pre-generated paper decks
- `projects` - User paper collections

### Cron Jobs (vercel.json)
Paper ingestion runs every 6 hours. Embeddings, citations, slates, and stats run daily in sequence starting at 2 AM UTC.

## Environment Variables

Required in `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_APP_URL
CRON_SECRET
```

## Key Patterns

- API routes use Edge Runtime for reads, Serverless for writes
- Supabase RLS policies enforce user data isolation
- Custom swipe implementation in `SimpleSwipeCard.tsx` (no external swipe library)
- PDF preview using pdf.js (lazy-loaded)
- Quota enforcement is server-side only (10 hot/day, 5 bookmarks/day for free tier)
- PDFs are loaded through `/api/pdf-proxy` to avoid CORS issues

### PDF Loading Priority
In Today's Hot and Projects views, PDFs load in this order:
1. User-uploaded PDF (highest priority)
2. Approved source (previously tested/working)
3. Any open access PDF from paper locations (arXiv, bioRxiv, etc.)

## Dialogs

All dialogs use the single `Dialog` component from `components/ui/dialog.tsx`. Do NOT create new dialog components or duplicate dialog logic. The existing primitives are:

- `Dialog` — portal wrapper with backdrop
- `DialogContent` — centered card (default `max-w-md`; override via className for narrower/wider dialogs)
- `DialogHeader`, `DialogTitle`, `DialogDescription` — standard header
- `DialogFooter` — action buttons row
- `DialogTrigger` — optional trigger button

For alert/confirm dialogs, use `AlertDialog` from `components/ui/alert-dialog.tsx` (same pattern, adds Action/Cancel buttons).

**Width convention:**
- Default (`max-w-md`) suits most dialogs — do not add `max-w-md` or `sm:max-w-md` as it's redundant
- Use `max-w-sm` for compact dialogs (e.g. tag management)
- Use `sm:max-w-[600px]` or larger only for admin/complex forms

**Toast API:** Use `showToast({ message, type: 'success' | 'error' | 'info' })` from `useToast()`. NOT the shadcn `toast()` pattern.

## Cache Busting

Cache versioning is **automatic**. The service worker (`public/sw.js`) is regenerated at build time with the git commit SHA as the version. This happens via `scripts/generate-sw.js` which runs as a prebuild step.

The service worker uses `skipWaiting()` and `clients.claim()` to activate immediately without requiring users to close all tabs.

To manually regenerate: `node scripts/generate-sw.js`
