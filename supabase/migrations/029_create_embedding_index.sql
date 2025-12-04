-- Migration 029: Finalize vector search configuration
-- This migration completes the setup for semantic search
-- Indexes help with model_version queries and filtering

-- Create index for faster model_version filtering
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_model_check ON paper_embeddings(model_version)
  WHERE embedding IS NOT NULL;

-- Create composite index for efficient queries by model and insertion time
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_model_created
  ON paper_embeddings(model_version, created_at DESC)
  WHERE embedding IS NOT NULL;

-- Create an index on papers_with_embeddings for quick filtering
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_not_null ON paper_embeddings(id)
  WHERE embedding IS NOT NULL;

-- Note on vector indexes:
-- HNSW/IVFFlat indexes for embedding column cannot be created here because:
-- 1. pgvector needs actual data to determine vector dimensionality
-- 2. The dimension is inferred from the first vector inserted
--
-- Vector search will still work without an index (using sequential scan)
-- For production with large datasets, you can manually create the index once embeddings exist:
-- CREATE INDEX idx_paper_embeddings_vector ON paper_embeddings USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
--
-- Or with Postgres directly after embeddings are populated.

-- Migration marker
COMMENT ON TABLE paper_embeddings IS 'Semantic vector embeddings - supports variable dimensions and multi-model embeddings (OpenAI 1536d, Qwen 4096d)';
