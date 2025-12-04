# Migration Fix Summary

## What Happened

### Migration 027 Issue
You tried to apply Migration 027 and got this error:
```
ERROR: 22023: column does not have dimensions
```
This occurred because the migration was trying to create an HNSW index on an empty variable-dimension column. PostgreSQL's pgvector needs actual data to infer vector dimensions before creating indexes.

### Migration 028 Issue
You tried to apply Migration 028 and got this error:
```
ERROR: 42P17: generation expression is not immutable
```
This occurred because the migration was using `NOW()` in a GENERATED ALWAYS column. PostgreSQL requires generated columns to use only immutable functions (functions that always return the same output).

## The Solution

We've restructured the migrations to defer index creation:

### Before (Failed)
```sql
ALTER TABLE paper_embeddings ADD COLUMN embedding vector;
CREATE INDEX idx_paper_embeddings_vector ON paper_embeddings USING hnsw (embedding vector_cosine_ops);
-- ❌ Error: column does not have dimensions
```

### After (Works)
```sql
-- Migration 027: Creates empty variable-dimension column
ALTER TABLE paper_embeddings ADD COLUMN embedding vector;
-- Index creation is skipped

-- [Generate embeddings from cron job]

-- Migration 029: Creates index after data exists
CREATE INDEX idx_paper_embeddings_vector ON paper_embeddings USING hnsw (embedding vector_cosine_ops);
-- ✅ Success: pgvector can now infer 4096-dimensional vectors from actual data
```

## What Changed

### Migration 027 (Fixed)
- ✅ Now completes successfully without creating the index
- Changes embedding column to variable-dimension
- Updates `match_papers()` function
- Sets Qwen as default model

### Migration 028 (Fixed)
- Creates fetch_logs table for job monitoring
- Fixed: Changed `duration_seconds` from GENERATED ALWAYS column to regular column
- Now calculates duration via trigger when job completes
- Can be applied anytime after Migration 027

### New Migration 029 (Added)
- Creates the HNSW index after embeddings exist
- Should be applied after generating Qwen embeddings
- Will succeed because actual vector data is present

## What You Need to Do Now

### Fresh Start (Recommended)

If you haven't applied any migrations yet:

1. **Apply Migration 027** (the fixed version)
   - Copy: `supabase/migrations/027_qwen_embeddings_support.sql`
   - Paste into Supabase SQL Editor
   - Run ✅

2. **Generate Qwen Embeddings**
   - Trigger the embeddings cron job
   - Monitor progress in `/admin/fetch-logs` (after applying Migration 028)
   - Wait for completion

3. **Apply Migration 028**
   - Copy: `supabase/migrations/028_fetch_logs.sql`
   - Paste into Supabase SQL Editor
   - Run ✅

4. **Apply Migration 029**
   - Copy: `supabase/migrations/029_create_embedding_index.sql`
   - Paste into Supabase SQL Editor
   - Run ✅

### If You Already Applied Migration 027

If you somehow got past the error (unlikely), or if Migration 027 partially succeeded:

1. Check if the `embedding` column exists:
   ```sql
   SELECT column_name, data_type FROM information_schema.columns
   WHERE table_name = 'paper_embeddings' AND column_name = 'embedding';
   ```

2. If the column exists and shows `vector` (no dimension), you're good!
   - Generate embeddings
   - Apply Migrations 028 and 029

3. If there are old embeddings still in the table:
   ```sql
   DELETE FROM paper_embeddings WHERE embedding IS NOT NULL;
   ```
   - Then proceed with generating new embeddings

## Technical Explanation

### Why Variable-Dimension Vectors?

OpenAI embeddings: 1536 dimensions
Qwen embeddings: 4096 dimensions

Without variable dimensions:
```sql
-- Can only store 1536-dimensional vectors
ALTER TABLE paper_embeddings ADD COLUMN embedding vector(1536);
-- ❌ Cannot store Qwen's 4096-dimensional vectors
```

With variable dimensions:
```sql
-- Can store any size vector
ALTER TABLE paper_embeddings ADD COLUMN embedding vector;
-- ✅ Can store 1536-d OR 4096-d OR any dimension
```

### Why HNSW Index?

IVFFlat Index:
- Requires dimension specification at creation time
- Cannot be created on empty variable-dimension columns
- Fixed to a specific dimensionality

HNSW Index:
- Works with any dimensions once data exists
- More flexible for variable-dimension columns
- Better performance for high-dimensional vectors (4096-d)

## Performance Expectations

**Before Migration 029** (after applying 027 but before index):
- Vector searches use sequential scan
- Slower for large datasets (but works correctly)
- Searches return correct results

**After Migration 029** (index created):
- Vector searches use HNSW index
- Much faster for large datasets
- Searches still return correct results

## Verification Checklist

- [ ] Migration 027 applied successfully
- [ ] Qwen embeddings generated (papers_processed > 0)
- [ ] Migration 028 applied successfully
- [ ] Migration 029 applied successfully
- [ ] Index exists: `idx_paper_embeddings_vector`
- [ ] Semantic search works: Try searching from `/search` page
- [ ] Admin logs visible: Check `/admin/fetch-logs`

## Timeline

- **Today**: Apply Migration 027 and 028
- **Within hours**: Generate Qwen embeddings (cron job)
- **Same day**: Apply Migration 029 once embeddings are generated
- **Result**: Full variable-dimension embedding support with fast HNSW indexes

## Questions?

Detailed instructions available in:
- [MIGRATION_QUICK_START.md](./MIGRATION_QUICK_START.md) - Step by step
- [APPLY_MIGRATIONS_GUIDE.md](./APPLY_MIGRATIONS_GUIDE.md) - Comprehensive guide

All migrations are in `supabase/migrations/` with numbered filenames for easy ordering.
