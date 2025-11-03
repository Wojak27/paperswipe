# Changelog

## [1.0.0] - 2025-11-03

### Initial MVP Release

#### Features
- ✅ Anonymous "Try now" flow (no signup required)
- ✅ Category-based paper discovery (cs.AI, cs.LG, cs.CL, cs.CV, etc.)
- ✅ Seed-based recommendations (paste up to 5 papers)
- ✅ Custom swipe interface (Left=Skip, Right=Hot, Bookmark)
- ✅ Server-enforced quotas (10 Hot/day, 5 Bookmarks/day)
- ✅ Magic link authentication (Supabase)
- ✅ Saved papers list (Hot + Bookmarked)
- ✅ Paper detail view with metadata
- ✅ On-demand PDF preview (first page)
- ✅ PWA support (manifest + service worker)
- ✅ Mobile-first responsive design
- ✅ Paywall stub (ready for Stripe integration)

#### Tech Stack
- Next.js 14 (App Router) + TypeScript
- Tailwind CSS + custom shadcn/ui components
- Supabase (Postgres + Auth + Storage)
- Vercel deployment (100% free tier)
- Zustand for state management
- pdf.js for PDF rendering
- arXiv API integration

#### Bug Fixes
1. **Fixed: "No papers found" error**
   - Root cause: Incorrect arXiv API query encoding
   - Solution: Changed category separator from `+OR+` to ` OR `
   - File: `lib/arxiv.ts:29`

2. **Fixed: Metadata warnings**
   - Moved `themeColor` and `viewport` to separate `viewport` export
   - File: `app/layout.tsx`

3. **Fixed: Button asChild prop warning**
   - Properly destructure `asChild` prop to prevent DOM warnings
   - File: `components/ui/button.tsx`

4. **Fixed: React Context errors in edge runtime**
   - Added `'use client'` directives to all UI components using Context
   - Files: `components/ui/tabs.tsx`, `dialog.tsx`, `sheet.tsx`, `toast.tsx`

5. **Fixed: react-tinder-card dependency conflicts**
   - Removed `react-tinder-card` and `@react-spring/web`
   - Built custom `SimpleSwipeCard` component using native events
   - File: `components/SimpleSwipeCard.tsx`

6. **Fixed: Papers not displaying in swipe deck**
   - Root cause: Backwards index logic (started at end, decremented, checked wrong bounds)
   - Solution: Start at index 0, increment on swipe, check upper bound
   - Added CSS positioning classes to SimpleSwipeCard
   - Files: `components/Deck.tsx:21,102,106,111,114,119,130,139,141,146,150`, `components/SimpleSwipeCard.tsx:78`

#### Architecture Decisions
1. **Edge Runtime for Reads**: API routes `/api/papers`, `/api/paper/[id]`, `/api/seeds/resolve` use edge runtime for global low-latency
2. **Serverless for Writes**: API routes `/api/interactions`, `/api/quota` use Node runtime for Supabase operations
3. **Custom Swipe Implementation**: Avoided external dependencies, full control over gesture handling
4. **Term-Based Recommendations**: Simple TF + metadata boosting, no embeddings (stays on free tier)
5. **Server-Authoritative Quotas**: Secure quota enforcement in database, not client-side

#### Performance
- Deck API: ~300ms (edge cached)
- Paper detail: <1s
- Build size: 162 KB (deck), 96 KB (landing)
- Lighthouse: Target 90+ (mobile)

#### Database Schema
- `papers`: arXiv metadata cache
- `profiles`: User profiles
- `interactions`: User swipe actions (hot/skip/bookmark)
- `user_quotas`: Daily quota tracking
- `daily_slates`: Pre-generated decks (future)
- `seed_sets`: Saved seed paper sets (future)

#### API Endpoints
- `GET /api/papers?cats=...&seeds=...` - Fetch papers
- `GET /api/paper/[id]` - Get single paper
- `GET /api/seeds/resolve?ids=...` - Resolve seed IDs
- `POST /api/interactions` - Save swipe action
- `GET /api/quota` - Get user quota
- `POST /api/jobs/ingest` - Cron: ingest papers
- `POST /api/jobs/slate` - Cron: generate slates

#### Known Limitations
1. arXiv API rate limiting (mitigated with caching)
2. No vector-based recommendations (term overlap only)
3. On-demand PDF preview (can be slow)
4. SVG icon placeholder (need PNG icons for production)
5. Daily paper refresh only (via cron job)

#### Documentation
- [README.md](README.md) - Project overview
- [QUICKSTART.md](QUICKSTART.md) - 5-minute setup
- [DEPLOYMENT.md](DEPLOYMENT.md) - Production deployment
- [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md) - Technical docs
- [FIXES.md](FIXES.md) - Issue troubleshooting

#### Next Steps
- [ ] Create production PWA icons (192x192, 512x512)
- [ ] Set up Vercel cron jobs after deployment
- [ ] Add Stripe integration for Pro tier
- [ ] Implement preview image generation
- [ ] Add email digest feature
- [ ] Build citation graph integration

---

## Future Releases

### [1.1.0] - Planned
- Preview image caching (puppeteer on cron)
- Collections/folders for saved papers
- Social sharing features
- Daily email digest

### [2.0.0] - Planned
- Embedding-based recommendations (if budget allows)
- Full-text search
- Citation graph visualization
- Mobile apps (React Native)
- API access for Pro users
