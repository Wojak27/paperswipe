# Cron Job Debugging Guide

This guide explains how to debug and monitor the cron jobs in PaperSwipe.

## Available Cron Jobs

| Job Name | Endpoint | Method | Schedule | Purpose |
|----------|----------|--------|----------|---------|
| **ingest** | `/api/jobs/ingest` | POST | Daily | Fetch recent papers from arXiv and store in database |
| **generate-slates** | `/api/jobs/generate-slates` | GET | Daily | Pre-compute personalized feeds for all active users |
| **generate-embeddings** | `/api/jobs/generate-embeddings` | GET | As needed | Generate vector embeddings for papers |
| **update-stats** | `/api/jobs/update-stats` | GET | Every 6h | Update paper statistics and co-occurrence matrix |
| **slate** | `/api/jobs/slate` | GET | As needed | Generate slate for a specific user |

## Debug Endpoint

A new debug endpoint has been added: `/api/jobs/debug`

### View Recent Logs

Get the last 50 cron job executions:

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
  http://localhost:3000/api/jobs/debug
```

Get logs for a specific job:

```bash
curl -H "Authorization: Bearer YOUR_CRON_SECRET" \
  "http://localhost:3000/api/jobs/debug?job=ingest&limit=20"
```

### Manually Trigger a Job

Trigger any cron job manually for testing:

```bash
curl -X POST \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"job": "ingest"}' \
  http://localhost:3000/api/jobs/debug
```

Available jobs: `ingest`, `generate-slates`, `generate-embeddings`, `update-stats`, `slate`

### Clear Logs

Clear all cron job logs:

```bash
curl -X DELETE \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  http://localhost:3000/api/jobs/debug
```

## Using the Cron Logger

The new `cronLogger` utility provides structured logging for all cron jobs.

### In Your Cron Job Code

```typescript
import { executeCronJob } from '@/lib/cron-logger';

export async function GET(request: Request) {
  return await executeCronJob(
    'my-cron-job',
    { someParam: 'value' },
    async () => {
      // Your cron job logic here
      const result = await doSomeWork();
      return NextResponse.json({ success: true, result });
    }
  );
}
```

This automatically logs:
- Start time
- End time
- Duration (ms)
- Success/failure status
- Error details (if failed)
- Custom parameters

## Log Format

Each log entry contains:

```typescript
{
  jobName: string;           // Name of the cron job
  startTime: string;         // ISO timestamp when job started
  endTime?: string;          // ISO timestamp when job ended
  status: 'started' | 'success' | 'error';
  duration?: number;         // Execution time in milliseconds
  details?: Record<string, any>;  // Custom job parameters/results
  error?: string;            // Error message (if failed)
  errorStack?: string;       // Stack trace (if failed)
}
```

## Production Debugging

### Check Vercel Logs

1. Go to Vercel Dashboard → Your Project → Logs
2. Filter by `/api/jobs/`
3. Look for `[CRON START]`, `[CRON SUCCESS]`, or `[CRON ERROR]` prefixes

### Check Supabase Database

Some jobs update database tables. Check these tables:
- `daily_slates` - Generated user feeds
- `paper_stats` - Aggregated paper statistics
- `paper_cooccurrence` - Collaborative filtering data
- `paper_embeddings` - Vector embeddings

### Common Issues

#### 1. Job Times Out

**Symptom:** Job starts but never completes
**Solution:**
- Check Vercel function timeout limits (max 10s on Hobby, 60s on Pro)
- Break job into smaller chunks
- Use background processing for long tasks

#### 2. Authorization Failed

**Symptom:** `401 Unauthorized`
**Solution:**
- Verify `CRON_SECRET` environment variable is set
- Check Vercel cron configuration uses correct Authorization header
- Ensure header format: `Authorization: Bearer YOUR_SECRET`

#### 3. Database Errors

**Symptom:** Job fails with database errors
**Solution:**
- Check Supabase connection is working
- Verify RLS policies allow service role access
- Check for missing tables or columns

#### 4. Rate Limiting

**Symptom:** arXiv API returns errors
**Solution:**
- Reduce batch size
- Add delays between requests
- Check arXiv API usage guidelines

## Monitoring Best Practices

1. **Check logs regularly** using the debug endpoint
2. **Monitor execution times** to catch performance regressions
3. **Set up alerts** for failed jobs (use Vercel integrations)
4. **Test locally** before deploying changes to production
5. **Keep logs** for at least 100 executions (configurable in `cron-logger.ts`)

## Environment Variables

Required for cron jobs:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-key

# Cron Security
CRON_SECRET=your-secret-key

# App URL (for manual triggers)
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

## Vercel Cron Configuration

Example `vercel.json`:

```json
{
  "crons": [
    {
      "path": "/api/jobs/ingest",
      "schedule": "0 2 * * *"
    },
    {
      "path": "/api/jobs/generate-slates",
      "schedule": "0 3 * * *"
    },
    {
      "path": "/api/jobs/update-stats",
      "schedule": "0 */6 * * *"
    }
  ]
}
```

## Testing Locally

### 1. Set Environment Variables

Create `.env.local`:

```env
CRON_SECRET=test-secret-123
```

### 2. Trigger Jobs Manually

```bash
# Ingest papers
curl -X POST \
  -H "Authorization: Bearer test-secret-123" \
  http://localhost:3000/api/jobs/ingest

# Generate slates
curl -H "Authorization: Bearer test-secret-123" \
  http://localhost:3000/api/jobs/generate-slates

# View logs
curl -H "Authorization: Bearer test-secret-123" \
  http://localhost:3000/api/jobs/debug
```

### 3. Check Console Output

Look for:
```
[CRON START] ingest
[CRON SUCCESS] ingest - 1234ms
```

Or errors:
```
[CRON ERROR] ingest - 567ms Error: Failed to fetch papers
```

## Next Steps

- [ ] Add automated alerts for failed jobs
- [ ] Create dashboard for cron job monitoring
- [ ] Add metrics tracking (success rate, avg duration)
- [ ] Implement retry logic for transient failures
