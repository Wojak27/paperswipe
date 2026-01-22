-- Migration: Extraction functions for normalized OpenAlex entities
-- These functions extract data from openalex_data JSONB and populate the normalized tables

-- ============================================================================
-- EXTRACT INSTITUTIONS
-- ============================================================================

-- Extract institutions from authorships[].institutions[]
CREATE OR REPLACE FUNCTION extract_work_institutions(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  authorship JSONB;
  institution JSONB;
  v_author_id TEXT;
  v_institution_id TEXT;
BEGIN
  -- Handle null or missing authorships
  IF p_openalex_data->'authorships' IS NULL THEN
    RETURN;
  END IF;

  FOR authorship IN SELECT * FROM jsonb_array_elements(p_openalex_data->'authorships')
  LOOP
    v_author_id := extract_openalex_id(authorship->'author'->>'id');
    IF v_author_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Handle null or missing institutions array
    IF authorship->'institutions' IS NULL THEN
      CONTINUE;
    END IF;

    FOR institution IN SELECT * FROM jsonb_array_elements(authorship->'institutions')
    LOOP
      v_institution_id := extract_openalex_id(institution->>'id');
      IF v_institution_id IS NULL THEN
        CONTINUE;
      END IF;

      -- Upsert institution
      INSERT INTO institutions (id, display_name, ror, country_code, type, last_updated_at)
      VALUES (
        v_institution_id,
        COALESCE(institution->>'display_name', 'Unknown'),
        institution->>'ror',
        institution->>'country_code',
        institution->>'type',
        NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        display_name = COALESCE(EXCLUDED.display_name, institutions.display_name),
        ror = COALESCE(EXCLUDED.ror, institutions.ror),
        country_code = COALESCE(EXCLUDED.country_code, institutions.country_code),
        type = COALESCE(EXCLUDED.type, institutions.type),
        last_updated_at = NOW();

      -- Link author to institution for this work
      INSERT INTO author_institutions (work_id, author_id, institution_id)
      VALUES (p_work_id, v_author_id, v_institution_id)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- EXTRACT TOPICS (with hierarchy)
-- ============================================================================

-- Extract topics with full hierarchy (domain -> field -> subfield -> topic)
CREATE OR REPLACE FUNCTION extract_work_topics(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  topic JSONB;
  v_topic_id TEXT;
  v_domain_id TEXT;
  v_field_id TEXT;
  v_subfield_id TEXT;
  v_is_primary BOOLEAN;
  v_primary_topic_id TEXT;
BEGIN
  -- Handle null or missing topics
  IF p_openalex_data->'topics' IS NULL THEN
    RETURN;
  END IF;

  -- Get primary topic ID for comparison
  v_primary_topic_id := extract_openalex_id(p_openalex_data->'primary_topic'->>'id');

  FOR topic IN SELECT * FROM jsonb_array_elements(p_openalex_data->'topics')
  LOOP
    v_topic_id := extract_openalex_id(topic->>'id');
    IF v_topic_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Extract hierarchy IDs
    v_domain_id := extract_openalex_id(topic->'domain'->>'id');
    v_field_id := extract_openalex_id(topic->'field'->>'id');
    v_subfield_id := extract_openalex_id(topic->'subfield'->>'id');

    -- Upsert domain (top level)
    IF v_domain_id IS NOT NULL THEN
      INSERT INTO domains (id, display_name)
      VALUES (v_domain_id, COALESCE(topic->'domain'->>'display_name', 'Unknown'))
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Upsert field (second level)
    IF v_field_id IS NOT NULL THEN
      INSERT INTO fields (id, display_name, domain_id)
      VALUES (v_field_id, COALESCE(topic->'field'->>'display_name', 'Unknown'), v_domain_id)
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Upsert subfield (third level)
    IF v_subfield_id IS NOT NULL THEN
      INSERT INTO subfields (id, display_name, field_id)
      VALUES (v_subfield_id, COALESCE(topic->'subfield'->>'display_name', 'Unknown'), v_field_id)
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Upsert topic (lowest level)
    INSERT INTO topics (id, display_name, subfield_id, openalex_data)
    VALUES (v_topic_id, COALESCE(topic->>'display_name', 'Unknown'), v_subfield_id, topic)
    ON CONFLICT (id) DO NOTHING;

    -- Create work-topic relationship
    v_is_primary := (v_topic_id = v_primary_topic_id);
    INSERT INTO work_topics (work_id, topic_id, score, is_primary)
    VALUES (p_work_id, v_topic_id, (topic->>'score')::REAL, v_is_primary)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- EXTRACT KEYWORDS
-- ============================================================================

CREATE OR REPLACE FUNCTION extract_work_keywords(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  keyword JSONB;
  v_keyword_id TEXT;
BEGIN
  -- Handle null or missing keywords
  IF p_openalex_data->'keywords' IS NULL THEN
    RETURN;
  END IF;

  FOR keyword IN SELECT * FROM jsonb_array_elements(p_openalex_data->'keywords')
  LOOP
    v_keyword_id := extract_openalex_id(keyword->>'id');
    IF v_keyword_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Upsert keyword
    INSERT INTO keywords (id, display_name)
    VALUES (v_keyword_id, COALESCE(keyword->>'display_name', 'Unknown'))
    ON CONFLICT (id) DO NOTHING;

    -- Create work-keyword relationship
    INSERT INTO work_keywords (work_id, keyword_id, score)
    VALUES (p_work_id, v_keyword_id, (keyword->>'score')::REAL)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- EXTRACT CONCEPTS
-- ============================================================================

CREATE OR REPLACE FUNCTION extract_work_concepts(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  concept JSONB;
  v_concept_id TEXT;
BEGIN
  -- Handle null or missing concepts
  IF p_openalex_data->'concepts' IS NULL THEN
    RETURN;
  END IF;

  FOR concept IN SELECT * FROM jsonb_array_elements(p_openalex_data->'concepts')
  LOOP
    v_concept_id := extract_openalex_id(concept->>'id');
    IF v_concept_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Upsert concept
    INSERT INTO concepts (id, display_name, wikidata, level)
    VALUES (
      v_concept_id,
      COALESCE(concept->>'display_name', 'Unknown'),
      concept->>'wikidata',
      (concept->>'level')::INTEGER
    )
    ON CONFLICT (id) DO NOTHING;

    -- Create work-concept relationship
    INSERT INTO work_concepts (work_id, concept_id, score)
    VALUES (p_work_id, v_concept_id, (concept->>'score')::REAL)
    ON CONFLICT DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- EXTRACT FUNDERS AND AWARDS
-- ============================================================================

CREATE OR REPLACE FUNCTION extract_work_funders(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  funder JSONB;
  award JSONB;
  v_funder_id TEXT;
  v_award_id TEXT;
BEGIN
  -- Extract funders
  IF p_openalex_data->'funders' IS NOT NULL THEN
    FOR funder IN SELECT * FROM jsonb_array_elements(p_openalex_data->'funders')
    LOOP
      v_funder_id := extract_openalex_id(funder->>'id');
      IF v_funder_id IS NULL THEN
        CONTINUE;
      END IF;

      -- Upsert funder
      INSERT INTO funders (id, display_name, ror, openalex_data, last_updated_at)
      VALUES (
        v_funder_id,
        COALESCE(funder->>'display_name', 'Unknown'),
        funder->>'ror',
        funder,
        NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        display_name = COALESCE(EXCLUDED.display_name, funders.display_name),
        ror = COALESCE(EXCLUDED.ror, funders.ror),
        last_updated_at = NOW();

      -- Create work-funder relationship
      INSERT INTO work_funders (work_id, funder_id)
      VALUES (p_work_id, v_funder_id)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  -- Extract awards
  IF p_openalex_data->'awards' IS NOT NULL THEN
    FOR award IN SELECT * FROM jsonb_array_elements(p_openalex_data->'awards')
    LOOP
      v_award_id := extract_openalex_id(award->>'id');
      v_funder_id := extract_openalex_id(award->>'funder_id');
      IF v_award_id IS NULL THEN
        CONTINUE;
      END IF;

      -- Upsert award
      INSERT INTO awards (id, display_name, funder_id, funder_award_id, doi)
      VALUES (
        v_award_id,
        COALESCE(award->>'display_name', 'Unknown'),
        v_funder_id,
        award->>'funder_award_id',
        award->>'doi'
      )
      ON CONFLICT (id) DO NOTHING;

      -- Create work-award relationship
      INSERT INTO work_awards (work_id, award_id)
      VALUES (p_work_id, v_award_id)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;
END;
$$ LANGUAGE plpgsql;
