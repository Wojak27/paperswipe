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

-- Note on vector indexes:
-- HNSW/IVFFlat indexes for embedding column cannot be created in migrations because:
-- 1. pgvector needs actual vector data to determine dimensionality
-- 2. The dimension is inferred from the first vector inserted
-- 3. Indexes fail with "column does not have dimensions" if created too early
--
-- Vector search works without index (just slower via sequential scan)
-- For production with large datasets, create the index manually once embeddings exist:
-- CREATE INDEX idx_paper_embeddings_vector ON paper_embeddings USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
--
-- See CREATE_VECTOR_INDEX.md for detailed instructions.

-- Migration marker
COMMENT ON TABLE paper_embeddings IS 'Semantic vector embeddings - supports variable dimensions and multi-model embeddings (OpenAI 1536d, Qwen 4096d)';
