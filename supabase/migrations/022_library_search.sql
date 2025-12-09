-- Migration 022: Library Search Function

-- Function: search_papers_local
-- Full text search for the library page using the 'tsv' column on papers.
-- Returns papers ranked by text relevance.

CREATE OR REPLACE FUNCTION search_papers_local(
  search_query TEXT,
  match_count INT DEFAULT 50,
  offset_val INT DEFAULT 0
)
RETURNS TABLE (
  id TEXT,
  title TEXT,
  abstract TEXT,
  authors TEXT[],
  categories TEXT[],
  published_at TIMESTAMPTZ,
  pdf_path TEXT,
  rank FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id,
    p.title,
    p.abstract,
    p.authors,
    p.categories,
    p.published_at,
    p.pdf_path,
    ts_rank(p.tsv, websearch_to_tsquery('english', search_query)) AS rank
  FROM papers p
  WHERE p.tsv @@ websearch_to_tsquery('english', search_query)
  ORDER BY rank DESC, p.published_at DESC
  LIMIT match_count
  OFFSET offset_val;
END;
$$;

COMMENT ON FUNCTION search_papers_local IS 'Search papers by text relevance for library dashboard';
