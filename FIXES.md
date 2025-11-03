# Bug Fixes & Issues

## Issue: "No papers found" when trying the app

**Symptom**: When selecting categories and clicking "Start swiping", the deck page shows "No papers found".

**Root Cause**: The arXiv API query was malformed. The category query was using `+OR+` as the separator, which when passed through `encodeURIComponent()` became `%2BOR%2B`, breaking the arXiv search syntax.

**Solution**: Changed the category query separator from `+OR+` to ` OR ` (space-separated) in `lib/arxiv.ts`:

```typescript
// Before (broken):
const catQuery = categories.map(cat => `cat:${cat}`).join('+OR+');

// After (fixed):
const catQuery = categories.map(cat => `cat:${cat}`).join(' OR ');
```

**Result**: The query is now correctly encoded as `cat:cs.AI OR cat:cs.LG`, which arXiv understands.

**Testing**:
```bash
# Should return 10+ papers
curl "http://localhost:3000/api/papers?cats=cs.AI,cs.LG" | jq '.items | length'
```

## Development Server Issues

**Issue**: After building, edge runtime routes may fail with "ENOENT: edge-runtime-webpack.js not found"

**Solution**:
1. Clean the build: `rm -rf .next`
2. Rebuild: `pnpm build`
3. Restart dev server: `pnpm dev`

This ensures the edge runtime is properly compiled.

## Environment Setup

**Required**:
- Node.js 18+ (use nvm)
- pnpm installed
- Supabase project configured
- `.env.local` with all required variables

**Common Issues**:
- Missing `NEXT_PUBLIC_SUPABASE_URL` → App fails to connect to database
- Missing `SUPABASE_SERVICE_ROLE_KEY` → Server actions fail
- Invalid Supabase credentials → Auth doesn't work

**Verification**:
```bash
# Check environment
cat .env.local | grep SUPABASE

# Should show all three Supabase variables
```

## Supabase Setup

**Database Migration**:
1. Go to Supabase SQL Editor
2. Copy entire contents of `supabase/migrations/001_initial_schema.sql`
3. Run the SQL
4. Verify tables exist: papers, profiles, interactions, user_quotas, daily_slates, seed_sets

**Storage Bucket**:
1. Go to Storage
2. Create new bucket: `previews`
3. Set to Public
4. Bucket is used for paper preview images (optional for MVP)

**Auth Configuration**:
1. Go to Authentication → URL Configuration
2. Add Site URL: `http://localhost:3000` (dev) or your production URL
3. Add Redirect URLs: `http://localhost:3000/**` and your production URLs
4. Test magic link auth works

## Build Warnings

### ✅ Fixed: Metadata warnings
**Was**:
```
⚠ Unsupported metadata themeColor/viewport in metadata export
```

**Fixed in**: `app/layout.tsx`

Moved `themeColor` and `viewport` from `metadata` export to separate `viewport` export:

```typescript
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#3b82f6',
};
```

### ✅ Fixed: Button asChild prop warning
**Was**:
```
Warning: React does not recognize the `asChild` prop on a DOM element
```

**Fixed in**: `components/ui/button.tsx` - Properly destructuring `asChild` prop

### PWA Icons

**Temporary**: Using SVG icon (`public/icon.svg`)

**For Production**: Create PNG icons (192x192 and 512x512) using ImageMagick or https://realfavicongenerator.net/

**ESLint warnings** (non-blocking):
```
react-hooks/exhaustive-deps: Missing dependencies
```

We've disabled the strict rule for `react/no-unescaped-entities` and downgraded `exhaustive-deps` to warnings in `.eslintrc.json`.

## Performance

If papers load slowly:
1. arXiv API rate limiting (wait 3-5 seconds between requests)
2. Network latency to arXiv servers
3. XML parsing overhead

**Mitigations**:
- Edge runtime caching (5 minutes)
- Batch requests where possible
- Pre-populate database with cron job (`/api/jobs/ingest`)

## Issue: Papers not displaying in swipe deck

**Symptom**: API returns papers successfully (visible in dev server logs), but the swipe deck shows "No more papers" immediately without displaying any cards.

**Root Cause**: The deck component had backwards index logic:
1. `currentIndex` started at `length - 1` instead of `0`
2. Swipe actions decremented index instead of incrementing
3. Conditional checks used `>= 0` instead of `< papers.length`
4. Missing CSS positioning classes on SimpleSwipeCard

**Solution**: Fixed in `components/Deck.tsx` and `components/SimpleSwipeCard.tsx`:

```typescript
// Deck.tsx Line 21 - Start at first paper (0), not last
const [currentIndex, setCurrentIndex] = useState(0);

// Deck.tsx Lines 102, 111, 119, 130 - Check upper bound, not lower
if (currentIndex < papers.length)

// Deck.tsx Lines 106, 114, 146, 150 - Increment forward through deck
setCurrentIndex(prev => prev + 1);

// SimpleSwipeCard.tsx Line 78 - Add positioning classes
className="select-none relative w-full h-full"
```

**Result**: Papers now display correctly starting from the first paper, advancing forward through the deck on each swipe.

**Testing**:
1. Go to http://localhost:3000/try
2. Select categories (e.g., cs.AI, cs.LG)
3. Click "Start swiping"
4. First paper should display immediately
5. Swipe left/right or use bottom buttons to advance
6. "No more papers" message appears only after all papers are swiped

## Future Improvements

- [ ] Better error messages in UI when arXiv is down
- [ ] Retry logic for arXiv API calls
- [ ] Progress indicator while fetching papers
- [ ] Fallback to cached papers if arXiv is unavailable
