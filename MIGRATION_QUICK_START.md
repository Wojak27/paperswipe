# Quick Start: Apply Migrations

## The Problem We Solved
Migration 027 was trying to create an HNSW index on an empty variable-dimension column, which failed. This is now fixed with a deferred approach.

## Apply These Migrations in Order

### Step 1: Apply Migration 027 (Right Now ✅)

Copy and paste this into Supabase SQL Editor:
- File: `supabase/migrations/027_qwen_embeddings_support.sql`
- Go to: https://app.supabase.com/project/YOUR_PROJECT_ID/sql/editor
- Click "New Query" → Paste → Run
- ✅ Should complete successfully (no index creation)

**What it does:**
- Changes embedding column to support any dimension
- Updates `match_papers()` function
- Sets Qwen as default embedding model

**What it doesn't do:**
- Does NOT create the index yet (that comes later)

---

### Step 2: Generate Qwen Embeddings

Once Migration 027 is applied, you can generate embeddings:

1. Visit the admin dashboard or trigger the embeddings cron job
2. The system will generate 4096-dimensional Qwen embeddings
3. Wait for completion (check `/admin/fetch-logs` to monitor progress)

---

### Step 3: Apply Migration 028 (After Step 1)

Copy and paste this into Supabase SQL Editor:
- File: `supabase/migrations/028_fetch_logs.sql`
- Go to: https://app.supabase.com/project/YOUR_PROJECT_ID/sql/editor
- Click "New Query" → Paste → Run
- ✅ Should complete successfully

**What it does:**
- Creates `fetch_logs` table for job monitoring
- Enables the `/admin/fetch-logs` dashboard

---

### Step 4: Apply Migration 029 (Safe to Apply Anytime)

Can be applied at any point, even before embeddings are generated:

Copy and paste this into Supabase SQL Editor:
- File: `supabase/migrations/029_create_embedding_index.sql`
- Go to: https://app.supabase.com/project/YOUR_PROJECT_ID/sql/editor
- Click "New Query" → Paste → Run
- ✅ Should complete successfully

**What it does:**
- If embeddings exist: Creates HNSW index for fast vector search
- If no embeddings: Warns you and defers creation, you can re-run after generating embeddings
- Always creates filtered index for model_version queries

**Why safe?**
- Migration is now smart and checks for embeddings
- Won't fail even if applied early
- Can be re-run multiple times safely

---

## Timeline Summary

| Step | When | What |
|------|------|------|
| 1 | Now | Apply Migration 027 |
| 2 | Anytime | Apply Migration 029 (safe even without embeddings) |
| 3 | Anytime after step 1 | Apply Migration 028 |
| 4 | Later | Generate Qwen embeddings (cron job) |
| 5 (Optional) | After embeddings | Re-run Migration 029 to create HNSW index |

**Simplified Order:**
1. Apply 027 → Apply 029 → Apply 028 → Generate embeddings

---

## How to Find Your Project ID

1. Go to https://app.supabase.com
2. Click on your project
3. In the URL bar: `https://app.supabase.com/project/YOUR_PROJECT_ID/...`
4. Copy the PROJECT_ID part

---

## Verify Migrations Were Applied

After each migration, you can verify it worked:

### After Migration 027:
```sql
-- Check embedding column exists and is variable-dimension
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'paper_embeddings' AND column_name = 'embedding';

-- Should show: embedding | vector (no dimension constraint)
```

### After Migration 028:
```sql
-- Check fetch_logs table exists
SELECT COUNT(*) FROM fetch_logs;

-- Should return 0 (empty table is fine)
```

### After Migration 029:
```sql
-- Check index was created
SELECT indexname FROM pg_indexes
WHERE tablename = 'paper_embeddings' AND indexname = 'idx_paper_embeddings_vector';

-- Should show the index name
```

---

## What If Something Goes Wrong?

### Error: "column does not have dimensions"
- You're trying to apply Migration 029 before generating embeddings
- Generate embeddings first, then apply Migration 029

### Error: "relation does not exist"
- The table doesn't exist yet
- Make sure you applied earlier migrations first

### Error: "Permission denied"
- You're not logged in with a role that has DDL permissions
- Make sure you're using your admin/service role key in Supabase

---

## Next Steps After All Migrations

1. Visit `/admin/fetch-logs` to see job execution logs
2. Visit `/admin/papers` to see paper statistics
3. Test semantic search with the new embeddings
4. Embeddings from both old and new models can coexist (tracked by `model_version`)

---

## Support

For detailed information, see [APPLY_MIGRATIONS_GUIDE.md](./APPLY_MIGRATIONS_GUIDE.md)
