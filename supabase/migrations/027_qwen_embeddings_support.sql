-- Migration 027: Add support for Qwen embeddings (4096 dimensions)
-- Updates paper_embeddings table to support variable dimension embeddings
-- Allows migration from OpenAI (1536) to Qwen (4096) embeddings

-- Drop the old embedding column with fixed 1536 dimensions
ALTER TABLE paper_embeddings DROP COLUMN embedding CASCADE;

-- Add new embedding column that can store vectors of any dimension
-- pgvector automatically determines dimensionality from data
-- Qwen embeddings are 4096 dimensions
ALTER TABLE paper_embeddings ADD COLUMN embedding vector;

-- Drop the old index that was specific to 1536 dimensions
DROP INDEX IF EXISTS idx_paper_embeddings_vector;

-- NOTE: Do NOT create the HNSW index on an empty variable-dimension column
-- The index will be created automatically after the first embedding is inserted
-- For now, we just use sequential scan until index can be created
-- Once embeddings exist, run this to create the index:
-- CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
--   ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
--   WITH (m = 16, ef_construction = 64);

-- Update the match_papers function to accept vectors of any dimension
CREATE OR REPLACE FUNCTION match_papers(
  query_embedding vector,
  match_threshold float DEFAULT 0.7,
  match_count int DEFAULT 20
)
RETURNS TABLE (
  paper_id TEXT,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    pe.paper_id,
    1 - (pe.embedding <=> query_embedding) AS similarity
  FROM paper_embeddings pe
  WHERE pe.embedding IS NOT NULL
    AND 1 - (pe.embedding <=> query_embedding) > match_threshold
  ORDER BY pe.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

COMMENT ON FUNCTION match_papers IS 'Find semantically similar papers using vector embeddings (supports any dimension)';

-- Update model_version to track which embedding model was used
-- This allows mixing different embedding models and re-embedding as needed
ALTER TABLE paper_embeddings ALTER COLUMN model_version SET DEFAULT 'qwen/qwen3-embedding-8b';

COMMENT ON COLUMN paper_embeddings.model_version IS 'Embedding model used: text-embedding-3-small (1536d) or qwen/qwen3-embedding-8b (4096d)';

-- Add index for querying by model_version to identify old embeddings
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_model ON paper_embeddings(model_version);

-- Migration marker
COMMENT ON TABLE paper_embeddings IS 'Semantic vector embeddings for AI-powered search - supports multiple embedding models (OpenAI 1536d, Qwen 4096d)';
