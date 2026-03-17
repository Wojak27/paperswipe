-- Updated cleanup: remove 7-day restriction, clean ALL orphaned works.
-- Also add cleanup for orphaned authors, sources, institutions, topics, etc.

-- 1. Update works cleanup: remove the 7-day age filter
CREATE OR REPLACE FUNCTION cleanup_orphaned_works(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM works
  WHERE id IN (
    SELECT w.id
    FROM works w
    LEFT JOIN work_interactions wi
      ON wi.work_id = w.id AND wi.action IN ('hot', 'bookmark')
    LEFT JOIN project_works pw ON pw.work_id = w.id
    LEFT JOIN paper_notes pn ON pn.work_id = w.id
    LEFT JOIN reading_progress rp ON rp.work_id = w.id
    LEFT JOIN pdf_annotations pa ON pa.work_id = w.id
    WHERE wi.work_id IS NULL
      AND pw.work_id IS NULL
      AND pn.work_id IS NULL
      AND rp.work_id IS NULL
      AND pa.work_id IS NULL
    ORDER BY w.created_at ASC
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Cleanup orphaned authors (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_authors(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM authors
  WHERE id IN (
    SELECT a.id
    FROM authors a
    LEFT JOIN work_authors wa ON wa.author_id = a.id
    WHERE wa.author_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Cleanup orphaned sources (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_sources(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM sources
  WHERE id IN (
    SELECT s.id
    FROM sources s
    LEFT JOIN work_sources ws ON ws.source_id = s.id
    WHERE ws.source_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Cleanup orphaned institutions (no author_institutions reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_institutions(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM institutions
  WHERE id IN (
    SELECT i.id
    FROM institutions i
    LEFT JOIN author_institutions ai ON ai.institution_id = i.id
    WHERE ai.institution_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Cleanup orphaned topics (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_topics(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM topics
  WHERE id IN (
    SELECT t.id
    FROM topics t
    LEFT JOIN work_topics wt ON wt.topic_id = t.id
    WHERE wt.topic_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Cleanup orphaned keywords (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_keywords(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM keywords
  WHERE id IN (
    SELECT k.id
    FROM keywords k
    LEFT JOIN work_keywords wk ON wk.keyword_id = k.id
    WHERE wk.keyword_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 7. Cleanup orphaned concepts (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_concepts(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM concepts
  WHERE id IN (
    SELECT c.id
    FROM concepts c
    LEFT JOIN work_concepts wc ON wc.concept_id = c.id
    WHERE wc.concept_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Cleanup orphaned funders (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_funders(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM funders
  WHERE id IN (
    SELECT f.id
    FROM funders f
    LEFT JOIN work_funders wf ON wf.funder_id = f.id
    WHERE wf.funder_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 9. Cleanup orphaned awards (no works reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_awards(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM awards
  WHERE id IN (
    SELECT a.id
    FROM awards a
    LEFT JOIN work_awards wa ON wa.award_id = a.id
    WHERE wa.award_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. Cleanup orphaned subfields (no topics reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_subfields(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM subfields
  WHERE id IN (
    SELECT sf.id
    FROM subfields sf
    LEFT JOIN topics t ON t.subfield_id = sf.id
    WHERE t.subfield_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 11. Cleanup orphaned fields (no subfields reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_fields(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM fields
  WHERE id IN (
    SELECT f.id
    FROM fields f
    LEFT JOIN subfields sf ON sf.field_id = f.id
    WHERE sf.field_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 12. Cleanup orphaned domains (no fields reference them)
CREATE OR REPLACE FUNCTION cleanup_orphaned_domains(batch_size INTEGER DEFAULT 5000)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM domains
  WHERE id IN (
    SELECT d.id
    FROM domains d
    LEFT JOIN fields f ON f.domain_id = d.id
    WHERE f.domain_id IS NULL
    LIMIT batch_size
  );

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 13. Master cleanup function that runs all cleanups in order
CREATE OR REPLACE FUNCTION cleanup_all_orphans(batch_size INTEGER DEFAULT 2000)
RETURNS TABLE(entity TEXT, deleted INTEGER) AS $$
BEGIN
  -- First: delete orphaned works (cascade removes junction rows)
  entity := 'works'; deleted := cleanup_orphaned_works(batch_size);
  RETURN NEXT;

  -- Then: delete orphaned entities (now that junction rows are gone)
  entity := 'authors'; deleted := cleanup_orphaned_authors(batch_size);
  RETURN NEXT;

  entity := 'sources'; deleted := cleanup_orphaned_sources(batch_size);
  RETURN NEXT;

  entity := 'institutions'; deleted := cleanup_orphaned_institutions(batch_size);
  RETURN NEXT;

  entity := 'topics'; deleted := cleanup_orphaned_topics(batch_size);
  RETURN NEXT;

  entity := 'keywords'; deleted := cleanup_orphaned_keywords(batch_size);
  RETURN NEXT;

  entity := 'concepts'; deleted := cleanup_orphaned_concepts(batch_size);
  RETURN NEXT;

  entity := 'funders'; deleted := cleanup_orphaned_funders(batch_size);
  RETURN NEXT;

  entity := 'awards'; deleted := cleanup_orphaned_awards(batch_size);
  RETURN NEXT;

  -- Finally: cleanup taxonomy hierarchy (bottom-up)
  entity := 'subfields'; deleted := cleanup_orphaned_subfields(batch_size);
  RETURN NEXT;

  entity := 'fields'; deleted := cleanup_orphaned_fields(batch_size);
  RETURN NEXT;

  entity := 'domains'; deleted := cleanup_orphaned_domains(batch_size);
  RETURN NEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
