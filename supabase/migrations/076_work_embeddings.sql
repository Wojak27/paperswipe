-- Migration 076: Work Embeddings Table
-- Recreates embeddings support for works (paper_embeddings was dropped in 067)

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS work_embeddings (
  work_id TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
  embedding vector(4096),
  model_version TEXT DEFAULT 'qwen/qwen3-embedding-8b',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE work_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_embeddings_public_read" ON work_embeddings
  FOR SELECT USING (true);

CREATE POLICY "work_embeddings_service_insert" ON work_embeddings
  FOR INSERT WITH CHECK (true);

CREATE POLICY "work_embeddings_service_update" ON work_embeddings
  FOR UPDATE USING (true);

-- RPC function for pairwise similarity within a set of works
CREATE OR REPLACE FUNCTION get_similar_work_pairs(
  p_work_ids TEXT[],
  p_min_similarity float DEFAULT 0.82,
  p_max_pairs int DEFAULT 500
)
RETURNS TABLE (work_id_a TEXT, work_id_b TEXT, similarity float)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    a.work_id AS work_id_a,
    b.work_id AS work_id_b,
    (1 - (a.embedding <=> b.embedding))::float AS similarity
  FROM work_embeddings a
  JOIN work_embeddings b ON a.work_id < b.work_id
  WHERE a.work_id = ANY(p_work_ids)
    AND b.work_id = ANY(p_work_ids)
    AND a.embedding IS NOT NULL
    AND b.embedding IS NOT NULL
    AND 1 - (a.embedding <=> b.embedding) > p_min_similarity
  ORDER BY similarity DESC
  LIMIT p_max_pairs;
END;
$$;
