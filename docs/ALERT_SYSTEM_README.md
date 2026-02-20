# Alert System Implementation Guide

## Overview

A complete Google Scholar email alert replacement system that integrates academic paper alerts directly into the swiping interface.

**Features:**
- 4 alert types: Keyword search, Author tracking, Category monitoring, Related papers
- Tier-based limits: Free users get 1 alert, Pro users get unlimited
- Daily automated processing (6:30 AM UTC)
- Papers appear in swipe feed with badges
- Hybrid recommendation algorithm for related papers

---

## Architecture

### Database Tables

1. **`scholar_alerts`** - Alert configurations
   - Stores user-created alerts with flexible JSONB config
   - Enforces tier limits via database trigger
   - Tracks last check time and discovery stats

2. **`alert_papers`** - Discovery tracking
   - Records which papers were found by which alerts
   - Tracks presentation status to avoid duplicates
   - Stores relevance scores for ranking

3. **`alert_feed_queue`** - Presentation queue
   - Papers waiting to appear in user's swipe feed
   - Deduplicated by (user_id, paper_id)
   - Highest relevance score wins for multi-alert matches

### Data Flow

```
Daily 6:30 AM UTC:
  ┌─────────────────────────────────────┐
  │ Cron: /api/cron/process-alerts      │
  └──────────────┬──────────────────────┘
                 │
                 ↓
  For each active alert:
    1. Execute search (arXiv API or vector search)
    2. Filter papers since last_checked_at
    3. Deduplicate against user history
    4. Add to alert_papers + alert_feed_queue
                 │
                 ↓
  ┌──────────────────────────────────────┐
  │ Slate Generation (daily/on-demand)   │
  │  - Fetch alert papers from queue     │
  │  - Inject at start of each mode      │
  │  - Mark as presented                 │
  └──────────────┬───────────────────────┘
                 │
                 ↓
  ┌──────────────────────────────────────┐
  │ User swipes through papers           │
  │  - Alert badge shows source          │
  │  - Papers removed from queue         │
  └──────────────────────────────────────┘
```

---

## API Endpoints

### Alert Management

```typescript
// List user's alerts
GET /api/alerts
Response: { alerts: Alert[] }

// Create new alert
POST /api/alerts
Body: {
  name: string,
  alert_type: 'keyword' | 'author' | 'category' | 'related_papers',
  config: {
    // Keyword
    query?: string,
    categories?: string[],

    // Author
    author_name?: string,

    // Category
    categories?: string[],

    // Related papers
    seed_paper_id?: string,
    seed_paper_title?: string
  }
}
Response: { alert: Alert }
Errors: 403 if free tier limit exceeded

// Update alert
PATCH /api/alerts/[id]
Body: { name?, config?, is_active? }

// Delete alert
DELETE /api/alerts/[id]

// Preview alert results
POST /api/alerts/preview
Body: { alert_type, config }
Response: { sample_papers: Paper[], count: number }
```

### Related Papers

```typescript
// Get papers similar to a seed paper
GET /api/papers/[paperId]/related?limit=20&exclude=id1,id2
Response: {
  paperId: string,
  relatedPapers: Array<{
    id, title, authors, abstract,
    relevanceScore: number,
    sources: string[]  // ['vector', 'semantic_scholar', 'co_citation']
  }>
}
```

### Alert Metadata

```typescript
// Get alert info for papers (for badges)
GET /api/alerts/metadata?paper_ids=id1,id2,id3
Response: {
  metadata: {
    [paperId]: {
      alertId: string,
      alertName: string,
      alertType: string,
      relevanceScore: number
    }
  }
}
```

### Cron Job

```typescript
// Process all active alerts (call daily)
POST /api/cron/process-alerts
Headers: { Authorization: 'Bearer <CRON_SECRET>' }
Response: {
  message: string,
  stats: {
    alertsProcessed: number,
    papersDiscovered: number,
    papersQueued: number,
    errors: number
  },
  duration: number
}
```

---

## Alert Types & Configurations

### 1. Keyword Alert

Searches arXiv for papers matching keywords in title/abstract.

```typescript
{
  alert_type: 'keyword',
  config: {
    query: 'attention mechanism transformers',
    categories: ['cs.AI', 'cs.LG']  // Optional filter
  }
}
```

**Implementation:** `searchByKeyword()` in `/lib/arxiv.ts`

### 2. Author Alert

Tracks new papers by a specific author.

```typescript
{
  alert_type: 'author',
  config: {
    author_name: 'Geoffrey Hinton',
    author_id: '...'  // Optional arXiv author ID
  }
}
```

**Implementation:** `searchByAuthor()` in `/lib/arxiv.ts`

### 3. Category Alert

Monitors arXiv categories for new papers.

```typescript
{
  alert_type: 'category',
  config: {
    categories: ['cs.CV', 'cs.RO']  // Can track multiple
  }
}
```

**Implementation:** `fetchRecentByCategories()` in `/lib/arxiv.ts`

### 4. Related Papers Alert

Finds papers similar to a seed paper using hybrid algorithm.

```typescript
{
  alert_type: 'related_papers',
  config: {
    seed_paper_id: '2103.00020',
    seed_paper_title: 'CLIP: Learning Transferable Visual Models'
  }
}
```

**Implementation:** Hybrid algorithm combining:
- Vector similarity (50%) - Embeddings via OpenAI
- Semantic Scholar recommendations (30%) - ML-based
- Co-citation analysis (20%) - Citation network

---

## Setup Instructions

### 1. Database Migration

```bash
# Apply migration 013_alert_system.sql
# Via Supabase Dashboard:
# 1. Go to SQL Editor
# 2. Copy migration file contents
# 3. Run SQL

# Or via CLI:
supabase db push
```

### 2. Environment Variables

Add to `.env.local`:

```bash
# Optional: Cron job security
CRON_SECRET=your-random-secret-here

# Existing variables needed:
# - DATABASE_URL (Supabase)
# - OPENAI_API_KEY (for embeddings)
```

### 3. Cron Job Setup

**Option A: Vercel Cron** (Recommended for Vercel deployments)

Create `vercel.json`:
```json
{
  "crons": [{
    "path": "/api/cron/process-alerts",
    "schedule": "30 6 * * *"
  }]
}
```

**Option B: GitHub Actions**

Create `.github/workflows/alert-cron.yml`:
```yaml
name: Process Alerts
on:
  schedule:
    - cron: '30 6 * * *'  # 6:30 AM UTC daily
jobs:
  process-alerts:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger alert processing
        run: |
          curl -X POST https://your-domain.com/api/cron/process-alerts \
            -H "Authorization: Bearer ${{ secrets.CRON_SECRET }}"
```

**Option C: Manual/Other Services**

Any cron service can POST to `/api/cron/process-alerts` daily.

---

## Usage Examples

### Creating Alerts via API

```typescript
// Keyword alert for ML papers
await fetch('/api/alerts', {
  method: 'POST',
  body: JSON.stringify({
    name: 'Machine Learning Papers',
    alert_type: 'keyword',
    config: {
      query: 'deep learning neural networks',
      categories: ['cs.LG', 'cs.AI']
    }
  })
});

// Related papers alert
await fetch('/api/alerts', {
  method: 'POST',
  body: JSON.stringify({
    name: 'Papers like GPT-4',
    alert_type: 'related_papers',
    config: {
      seed_paper_id: '2303.08774',
      seed_paper_title: 'GPT-4 Technical Report'
    }
  })
});
```

### Previewing Alert Results

```typescript
// Preview before creating
const preview = await fetch('/api/alerts/preview', {
  method: 'POST',
  body: JSON.stringify({
    alert_type: 'keyword',
    config: { query: 'reinforcement learning' }
  })
});

const { sample_papers, count } = await preview.json();
console.log(`This alert would find ${count} papers`);
```

### Displaying Alert Badges in UI

```typescript
// Fetch alert metadata for papers in slate
const paperIds = slate.map(p => p.id);
const response = await fetch(
  `/api/alerts/metadata?paper_ids=${paperIds.join(',')}`
);

const { metadata } = await response.json();

// Show badge for alert papers
{papers.map(paper => (
  <PaperCard key={paper.id}>
    {metadata[paper.id] && (
      <Badge>
        From: {metadata[paper.id].alertName} 🔔
      </Badge>
    )}
    <PaperContent {...paper} />
  </PaperCard>
))}
```

---

## Cost Analysis

### Infrastructure Costs

- **arXiv API**: $0 (free, generous rate limits)
- **Semantic Scholar API**: $0 (free tier, 100 req/sec shared)
- **OpenAI Embeddings**: ~$0.02 per 1M tokens (already in use)
- **Database**: Existing Supabase instance

**Total incremental cost: $0**

### Rate Limits

- arXiv: 3 requests/second (per implementation)
- Semantic Scholar: 100 requests/second (shared, free)
- Daily alert processing handles 1000s of users within limits

---

## Performance Considerations

### Cron Job Optimization

- Processes alerts sequentially to respect rate limits
- Batches database operations (upsert, not individual inserts)
- Skips alerts with no new papers
- Continues on individual alert failures

### Slate Generation

- Alert papers fetched once per slate generation
- Limited to 20 alert papers max per slate
- Marked as presented immediately to avoid re-querying

### Deduplication

- Primary key constraint on (user_id, paper_id) in queue
- Checks user interaction history before queuing
- Alert papers excluded from regular recommendations

---

## Monitoring & Debugging

### Logs to Monitor

```typescript
// Cron job logs
'[Alert Cron] Processing N active alerts'
'[Alert Cron] Found X new papers for alert Y'
'[Alert Cron] Completed in Xms'

// Slate generation logs
'[Alert Papers] Found N alert papers for user'
'[Alert Papers] Marked N papers as presented'

// API logs
'[Alerts API] Created keyword alert "..." for user'
```

### Common Issues

**Alert finds no papers:**
- Check `last_checked_at` - may be too recent
- Verify arXiv categories are correct
- Preview alert to test query

**Papers not appearing in feed:**
- Check `alert_feed_queue` table for user
- Verify slate generation is running
- Check if papers were already interacted with

**Tier limit errors:**
- Free users get 1 alert only
- Prompt to upgrade or disable existing alert
- Check `profiles.subscription_tier`

---

## Future Enhancements

### Phase 2 (Optional)

1. **Email notifications** - Optional email in addition to swiping
2. **Alert scheduling** - Daily/weekly/instant frequency options
3. **Negative filters** - Exclude certain topics/authors
4. **Alert analytics** - Discovery stats, engagement metrics
5. **Multi-seed related papers** - Combine multiple papers for recommendations

### Phase 3 (Advanced)

1. **Personalized ranking** - Learn from user interactions to refine relevance
2. **Alert suggestions** - Recommend alerts based on user's library
3. **Collaborative filtering** - "Users with similar alerts also follow..."
4. **Cross-source integration** - Add PubMed, bioRxiv, etc.

---

## Testing Checklist

### Manual Testing

- [ ] Create keyword alert → Preview shows results
- [ ] Create author alert → Saves successfully
- [ ] Create with free tier → Second alert blocked with upgrade message
- [ ] Run cron job manually → Papers appear in queue
- [ ] Generate slate → Alert papers appear first
- [ ] Swipe through papers → Alert badges display correctly
- [ ] Delete alert → Papers removed from queue

### API Testing

```bash
# Create alert
curl -X POST http://localhost:3000/api/alerts \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","alert_type":"keyword","config":{"query":"machine learning"}}'

# Preview alert
curl -X POST http://localhost:3000/api/alerts/preview \
  -H "Content-Type: application/json" \
  -d '{"alert_type":"keyword","config":{"query":"transformers"}}'

# Run cron (requires CRON_SECRET)
curl -X POST http://localhost:3000/api/cron/process-alerts \
  -H "Authorization: Bearer $CRON_SECRET"
```

---

## Files Modified/Created

### New Files

- `supabase/migrations/013_alert_system.sql` - Database schema
- `lib/alert-papers.ts` - Alert paper utilities
- `app/api/alerts/route.ts` - Create/list alerts
- `app/api/alerts/[id]/route.ts` - Update/delete alerts
- `app/api/alerts/preview/route.ts` - Preview alert results
- `app/api/alerts/metadata/route.ts` - Get alert badges
- `app/api/papers/[paperId]/related/route.ts` - Related papers (hybrid)
- `app/api/cron/process-alerts/route.ts` - Daily processing job

### Modified Files

- `lib/arxiv.ts` - Added search functions (searchByKeyword, searchByAuthor, advancedSearch)
- `lib/slate-generator.ts` - Inject alert papers into slates

---

## Support & Troubleshooting

For issues or questions:
1. Check logs in Supabase Dashboard → Database → Logs
2. Verify migration ran: Check if `scholar_alerts` table exists
3. Test cron job manually via API
4. Check this README for common issues

Migration 012 (cited_papers fix) should also be applied if seeing JSON in graph tooltips.
