-- Migration 029: Create HNSW index for embeddings after data exists
-- This migration must be run AFTER embeddings have been generated
-- It creates the index on the variable-dimension embedding column

-- Check if embeddings exist before creating the index
-- If no embeddings exist yet, this will be skipped safely
DO $$
DECLARE
  embedding_count INTEGER;
BEGIN
  -- Count embeddings with actual vector data
  SELECT COUNT(*) INTO embedding_count
  FROM paper_embeddings
  WHERE embedding IS NOT NULL;

  IF embedding_count > 0 THEN
    -- Only create index if embeddings exist
    CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
      ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
      WITH (m = 16, ef_construction = 64);

    RAISE NOTICE 'Created HNSW index on % embeddings', embedding_count;
  ELSE
    RAISE WARNING 'No embeddings found. Skipping HNSW index creation.';
    RAISE WARNING 'Run this migration again after generating embeddings.';
  END IF;
END $$;

-- Create index for faster model_version filtering (this is always safe)
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_model_check ON paper_embeddings(model_version)
  WHERE embedding IS NOT NULL;

-- Migration marker
COMMENT ON TABLE paper_embeddings IS 'Semantic vector embeddings with variable dimensions - HNSW index created if embeddings exist';
