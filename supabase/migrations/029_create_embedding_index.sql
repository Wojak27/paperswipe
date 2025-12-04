-- Migration 029: Create HNSW index for embeddings after data exists
-- This migration must be run AFTER embeddings have been generated
-- It creates the index on the variable-dimension embedding column

-- Create HNSW index for faster vector similarity search
-- This only works if there are embeddings in the table
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_vector
  ON paper_embeddings USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Create index for faster model_version filtering
CREATE INDEX IF NOT EXISTS idx_paper_embeddings_model_check ON paper_embeddings(model_version)
  WHERE embedding IS NOT NULL;

COMMENT ON INDEX idx_paper_embeddings_vector IS 'HNSW index for fast vector similarity search (created after embeddings generated)';
