# Tinder for arXiv

A mobile-first PWA for discovering arXiv papers through swipe interactions.

**Swipe through today's arXiv. Find the good stuff fast.**

![Status](https://img.shields.io/badge/status-MVP_Ready-success)
![Build](https://img.shields.io/badge/build-passing-brightgreen)
![Free Tier](https://img.shields.io/badge/deployment-free_tier_only-blue)

## Quick Start

Get up and running in 5 minutes! See [QUICKSTART.md](QUICKSTART.md) for detailed instructions.

```bash
# 1. Install dependencies
pnpm install

# 2. Set up Supabase (see QUICKSTART.md)
# 3. Configure .env.local with your Supabase credentials

# 4. Run dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000)

For production deployment, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Features

- **Anonymous Try**: Start swiping immediately without signup
- **Category Browse**: Filter by arXiv categories (cs.AI, cs.LG, etc.)
- **Seed Papers**: Paste up to 5 arXiv papers to get personalized recommendations
- **Swipe Deck**: Left=Skip (unlimited), Right=Hot (10/day), Bookmark (5/day)
- **PDF Preview**: View first page of papers inline
- **Magic Link Auth**: Email-based authentication via Supabase
- **Quota System**: Free tier limits with upgrade path

## Tech Stack

- **Framework**: Next.js 14 (App Router) + TypeScript
- **Styling**: Tailwind CSS + shadcn/ui
- **Database**: Supabase (Postgres + Auth + Storage)
- **Hosting**: Vercel (Hobby tier - FREE)
- **State**: Zustand
- **PDF**: pdf.js
- **External APIs**: arXiv API

## Documentation

- [QUICKSTART.md](QUICKSTART.md) - Get started in 5 minutes
- [DEPLOYMENT.md](DEPLOYMENT.md) - Production deployment guide
- [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md) - Complete technical overview
- [FIXES.md](FIXES.md) - Known issues and solutions

## Project Structure

```
app/          # Next.js pages & API routes
components/   # React components (UI + features)
lib/          # Utilities (arxiv, recs, quota, etc.)
supabase/     # Database migrations
public/       # Static assets & PWA files
```

## Free Tier Limits

- **Vercel**: 100GB bandwidth, sufficient for MVP
- **Supabase**: 500MB database, 1GB storage, 50k MAU
- **arXiv API**: Rate limited with built-in caching

All limits are sufficient for moderate production usage!
