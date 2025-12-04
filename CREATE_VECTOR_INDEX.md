# Creating the HNSW Vector Index

Since pgvector requires actual vector data to create HNSW indexes, Migration 029 creates only the supporting indexes. Here's how to create the vector similarity search index after your embeddings are generated.

## Background

- **Migration 027**: Creates variable-dimension embedding column ✅
- **Migration 028**: Creates fetch_logs table ✅
- **Migration 029**: Creates supporting indexes (not vector indexes) ✅
- **Embeddings Generation**: Creates 4096-dimensional vectors ✅
- **Vector Index**: Needs to be created after embeddings exist (this guide)

## Why Separate?

pgvector's HNSW indexes require:
1. Actual vector data to exist in the column
2. Vector dimensionality to be inferred from the data
3. Cannot be created on empty or all-NULL columns

Once you have 500+ embeddings, you can safely create the HNSW index.

## Method 1: Via Supabase SQL Editor (Recommended)

1. Go to: https://app.supabase.com/project/YOUR_PROJECT_ID/sql/editor
2. Click "New Query"
3. Paste this SQL:

```sql
-- Create HNSW index for fast vector similarity search
-- This index works best with 4096-dimensional Qwen embeddings
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
```

4. Click "Run"
5. Wait for completion (should take a few seconds for 500 embeddings)

## Method 2: Via psql Command Line

If you have psql installed and have your Supabase connection string:

```bash
psql "postgresql://[user]:[password]@[host]/[database]" -c \
"CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);"
```

## Method 3: Via Supabase CLI

```bash
supabase db execute "CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);"
```

## Verify Index Creation

After creating the index, verify it exists:

```sql
-- List all indexes on paper_embeddings table
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'paper_embeddings'
ORDER BY indexname;
```

Expected output should include:
```
idx_paper_embeddings_vector | CREATE INDEX idx_paper_embeddings_vector ON public.paper_embeddings USING hnsw (embedding vector_cosine_ops) WITH (m=16, ef_construction=64)
```

## Index Parameters Explained

### HNSW (Hierarchical Navigable Small World)
- Best for high-dimensional data (like 4096-d vectors)
- Excellent query performance
- ~100x faster than sequential scan for large datasets

### Parameter: `m = 16`
- Number of connections each node makes
- Higher = better quality, slower build time
- 16 is a good balance for most use cases

### Parameter: `ef_construction = 64`
- Controls index build quality
- Higher = better quality, slower build time
- 64 is reasonable for most datasets

### Parameter: `vector_cosine_ops`
- Uses cosine similarity for distance metric
- Perfect for embeddings from language models
- Measures angle between vectors (not magnitude)

## Performance Impact

**Without Index:**
- Semantic search uses sequential scan
- 500 embeddings: ~100-200ms per search
- Grows linearly with dataset size

**With HNSW Index:**
- Semantic search uses indexed search
- 500 embeddings: ~5-10ms per search
- Grows logarithmically with dataset size

## Troubleshooting

### Error: "column does not have dimensions"
- Embeddings haven't been generated yet
- Run embeddings generation first
- Then create the index

### Error: "index already exists"
- Index was already created
- Safe to ignore (using `IF NOT EXISTS`)
- Can verify with the verification query above

### Index is slow to create
- This is normal for large datasets
- Don't interrupt the process
- Takes ~1 second per 1000 embeddings typically

### Search is still slow
- Index might not be used
- Try analyzing the table: `ANALYZE paper_embeddings;`
- Verify index exists with verification query
- Check database logs for issues

## When to Create

| Scenario | Action |
|----------|--------|
| Just applied Migration 029, no embeddings yet | Wait for embeddings, then create index |
| Embeddings generated (500+) | Create index now |
| Adding new embeddings later | Index auto-maintains (no action needed) |
| Performance is acceptable | Optional (sequential scan works fine) |

## Optional: Index on Other Vector Columns

If you later add more vector columns (e.g., for different embedding models), create indexes similarly:

```sql
CREATE INDEX idx_embeddings_alternative
  ON paper_embeddings USING hnsw (alternative_embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
```

## Additional Resources

- [pgvector Documentation](https://github.com/pgvector/pgvector)
- [PostgreSQL Index Documentation](https://www.postgresql.org/docs/current/sql-createindex.html)
- Supabase Vector Search Guide

## Summary

1. ✅ Migration 029 applied (supporting indexes created)
2. ✅ Embeddings generated (500 papers with vectors)
3. ⏳ Create HNSW index (this guide) - ~1 minute
4. ✅ Semantic search is now 100x faster

**Next Step:** Run the SQL from Method 1 above in your Supabase dashboard.
