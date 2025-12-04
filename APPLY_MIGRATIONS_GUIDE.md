# Database Migration Guide

This guide explains how to apply pending database migrations to your Supabase project.

## Pending Migrations

### Migration 027: Qwen Embeddings Support
- **File**: `supabase/migrations/027_qwen_embeddings_support.sql`
- **Purpose**: Converts from fixed 1536-dimension embeddings to variable-dimension pgvector columns
- **Why needed**: Qwen embeddings are 4096-dimensional, and this migration allows storing embeddings from different models
- **Impact**: Drops and recreates the `embedding` column, updates the `match_papers()` function

### Migration 028: Fetch Logs Table
- **File**: `supabase/migrations/028_fetch_logs.sql`
- **Purpose**: Creates a new table to track background job execution (ingest, embeddings, citations, etc.)
- **Why needed**: Provides visibility into paper fetching jobs through the admin dashboard
- **Impact**: Creates new `fetch_logs` table with RLS policies and triggers

### Migration 029: Create Embedding Index
- **File**: `supabase/migrations/029_create_embedding_index.sql`
- **Purpose**: Creates HNSW index for fast vector similarity search
- **When to apply**: Anytime after Migration 027 (safe to apply early or late)
- **Smart behavior**:
  - If embeddings exist: Creates HNSW index immediately
  - If no embeddings: Warns and defers, can be re-run after embeddings are generated
  - Always safe to apply and re-apply

## Migration Workflow

The migrations should be applied in this order:

1. **Migration 027** (Qwen Embeddings Support) - Apply immediately
2. **Migration 029** (Create Index) - Safe to apply anytime (checks for embeddings)
3. **Migration 028** (Fetch Logs) - Apply after Migration 027
4. **Generate Qwen Embeddings** - Run the embeddings cron job to generate new embeddings
5. **(Optional) Re-run Migration 029** - If you want to confirm HNSW index is created with embeddings

**Simplified:** Just apply 027 → 028 → 029 in any order, then generate embeddings

## How to Apply Migrations

### Option A: Supabase Web Dashboard (Recommended)

1. Go to your Supabase project: https://app.supabase.com
2. Navigate to **SQL Editor** in the left sidebar
3. Click **Create a new query**
4. Copy the entire contents of `supabase/migrations/027_qwen_embeddings_support.sql`
5. Paste into the SQL editor
6. Click **Run** button (or press Cmd+Enter)
7. Verify the query executed successfully
8. Repeat steps 3-7 for `supabase/migrations/028_fetch_logs.sql`
9. After generating embeddings, repeat for `supabase/migrations/029_create_embedding_index.sql`

### Option B: Using Supabase CLI (if available)

```bash
supabase db push
```

This will detect pending migrations and apply them automatically.

## What Happens During Migration 027

The migration performs these operations:

1. **Drops the old embedding column**: Removes the fixed 1536-dimension vector column
2. **Creates new embedding column**: Creates a variable-dimension vector column
3. **Drops the old index**: Removes the IVFFlat index that was specific to 1536 dimensions
4. **Updates match_papers() function**: Function now accepts vectors of any dimension
5. **Sets model_version default**: New embeddings will default to 'qwen/qwen3-embedding-8b'

### Important Notes:
- **Data Loss**: Any existing embeddings will be lost (the old column is dropped)
- **No Index Initially**: The HNSW index is NOT created until embeddings exist (deferred to Migration 029)
- **Performance**: Without an index, vector searches will be slower initially (sequential scan)
- **Index Creation**: After generating Qwen embeddings, run Migration 029 to create the HNSW index
- **Timing**: Apply this migration BEFORE generating new Qwen embeddings

## What Happens During Migration 028

The migration creates:

1. **fetch_logs table**: Tracks paper fetching jobs with columns for:
   - `job_type`: Type of job (ingest, embeddings, citations, slates, etc.)
   - `status`: Current status (pending, running, success, error)
   - `papers_processed`, `papers_created`, `papers_updated`, `papers_skipped`: Job statistics
   - `error_message`: Detailed error if job failed
   - `details`: JSON metadata about the job
   - `duration_seconds`: Calculated duration when job completes

2. **Indexes**: For efficient querying by job type, status, and creation date
3. **RLS Policies**: Only admin users can view logs; system can create/update logs
4. **Trigger**: Auto-completes jobs by:
   - Setting `completed_at` timestamp when status changes to 'success' or 'error'
   - Calculating `duration_seconds` as the difference between completed_at and started_at

## Verifying Migrations

After applying, you can verify:

### Check Migration 027:
```sql
-- Check the embedding column type
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'paper_embeddings' AND column_name = 'embedding';

-- Should show: vector (with no dimension constraint)
```

### Check Migration 028:
```sql
-- List the fetch_logs table
SELECT * FROM fetch_logs LIMIT 1;

-- Should succeed (table exists)
```

## Next Steps

After applying migrations:

1. **Start using OpenRouter Qwen embeddings**: The vectorSearch.ts file is configured to use OpenRouter
2. **Generate embeddings**: Run the embeddings cron job to generate new 4096-dimensional embeddings
3. **Monitor in admin panel**: Visit `/admin/fetch-logs` to see job execution logs
4. **Test search**: Verify semantic search works with new embeddings

## Rollback

If you need to rollback:

### For Migration 027 (Rollback):
```sql
-- WARNING: This recreates the old column with 1536 dimensions
-- All previous embeddings are lost - this only restores the schema

ALTER TABLE paper_embeddings ADD COLUMN embedding vector(1536);
DROP INDEX IF EXISTS idx_paper_embeddings_vector;
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Restore old function signature
CREATE OR REPLACE FUNCTION match_papers(
  query_embedding vector(1536),
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 20
)
...
```

### For Migration 028 (Rollback):
```sql
DROP TABLE IF EXISTS fetch_logs CASCADE;
```

## Troubleshooting

### Error: "column does not have dimensions"
- This means the HNSW index creation failed because the column is empty
- The index will be created automatically when the first embedding is inserted
- Safe to ignore in development

### Error: "expected 1536 dimensions, not 4096"
- Migration 027 hasn't been applied yet
- The database still has the old fixed-dimension column
- Apply migration 027 first

### Error: "table fetch_logs does not exist"
- Migration 028 hasn't been applied yet
- Run the fetch logs migration

### Admin panel shows "No logs found"
- Migration 028 may not be applied (table doesn't exist)
- Or no cron jobs have run yet
- Logs are created automatically when cron jobs execute

## Support

If you encounter issues:
1. Check the Supabase logs: https://app.supabase.com/project/YOUR_PROJECT/logs
2. Verify migrations are in the correct order (027 before 028)
3. Ensure you have write permissions to your database
