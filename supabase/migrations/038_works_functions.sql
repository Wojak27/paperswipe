-- Migration Part 3: Helper functions
-- All functions extract SHORT OpenAlex IDs from URLs (e.g., W123456 from https://openalex.org/W123456)

-- Helper function to extract short ID from OpenAlex URL
CREATE OR REPLACE FUNCTION extract_openalex_id(full_url TEXT)
RETURNS TEXT AS $$
BEGIN
  IF full_url IS NULL THEN
    RETURN NULL;
  END IF;
  -- Extract ID from URL like https://openalex.org/W2741809807 -> W2741809807
  RETURN regexp_replace(full_url, '^https://openalex\.org/', '');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to extract and upsert authors from a work's openalex_data
CREATE OR REPLACE FUNCTION extract_work_authors(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  authorship JSONB;
  author_data JSONB;
  v_author_id TEXT;
BEGIN
  FOR authorship IN SELECT * FROM jsonb_array_elements(p_openalex_data->'authorships')
  LOOP
    author_data := authorship->'author';
    -- Extract short ID from full URL
    v_author_id := extract_openalex_id(author_data->>'id');

    IF v_author_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Upsert author with short ID
    INSERT INTO authors (id, display_name, orcid, openalex_data, last_updated_at)
    VALUES (
      v_author_id,
      COALESCE(author_data->>'display_name', 'Unknown'),
      author_data->>'orcid',
      author_data,
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      display_name = COALESCE(EXCLUDED.display_name, authors.display_name),
      orcid = COALESCE(EXCLUDED.orcid, authors.orcid),
      last_updated_at = NOW();

    -- Insert work_authors relationship
    INSERT INTO work_authors (work_id, author_id, author_position, is_corresponding, raw_author_name, raw_affiliation_string)
    VALUES (
      p_work_id,
      v_author_id,
      authorship->>'author_position',
      COALESCE((authorship->>'is_corresponding')::boolean, false),
      authorship->>'raw_author_name',
      authorship->>'raw_affiliation_string'
    )
    ON CONFLICT (work_id, author_id) DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to extract and upsert sources from a work's locations
CREATE OR REPLACE FUNCTION extract_work_sources(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  location JSONB;
  source_data JSONB;
  v_source_id TEXT;
  v_is_primary BOOLEAN;
BEGIN
  -- Get primary location source
  source_data := p_openalex_data->'primary_location'->'source';
  IF source_data IS NOT NULL AND source_data->>'id' IS NOT NULL THEN
    v_source_id := extract_openalex_id(source_data->>'id');

    INSERT INTO sources (id, display_name, type, issn_l, host_organization, host_organization_name, openalex_data, last_updated_at)
    VALUES (
      v_source_id,
      COALESCE(source_data->>'display_name', 'Unknown'),
      source_data->>'type',
      source_data->>'issn_l',
      source_data->>'host_organization',
      source_data->>'host_organization_name',
      source_data,
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      display_name = COALESCE(EXCLUDED.display_name, sources.display_name),
      type = COALESCE(EXCLUDED.type, sources.type),
      last_updated_at = NOW();

    INSERT INTO work_sources (work_id, source_id, is_primary, is_oa, pdf_url, landing_page_url, version)
    VALUES (
      p_work_id,
      v_source_id,
      true,
      COALESCE((p_openalex_data->'primary_location'->>'is_oa')::boolean, false),
      p_openalex_data->'primary_location'->>'pdf_url',
      p_openalex_data->'primary_location'->>'landing_page_url',
      p_openalex_data->'primary_location'->>'version'
    )
    ON CONFLICT (work_id, source_id) DO NOTHING;
  END IF;

  -- Loop through all locations
  FOR location IN SELECT * FROM jsonb_array_elements(p_openalex_data->'locations')
  LOOP
    source_data := location->'source';
    IF source_data IS NULL OR source_data->>'id' IS NULL THEN
      CONTINUE;
    END IF;

    v_source_id := extract_openalex_id(source_data->>'id');

    INSERT INTO sources (id, display_name, type, issn_l, host_organization, host_organization_name, openalex_data, last_updated_at)
    VALUES (
      v_source_id,
      COALESCE(source_data->>'display_name', 'Unknown'),
      source_data->>'type',
      source_data->>'issn_l',
      source_data->>'host_organization',
      source_data->>'host_organization_name',
      source_data,
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      display_name = COALESCE(EXCLUDED.display_name, sources.display_name),
      type = COALESCE(EXCLUDED.type, sources.type),
      last_updated_at = NOW();

    -- Check if this is the primary location
    v_is_primary := (extract_openalex_id(p_openalex_data->'primary_location'->'source'->>'id') = v_source_id);

    INSERT INTO work_sources (work_id, source_id, is_primary, is_oa, pdf_url, landing_page_url, version)
    VALUES (
      p_work_id,
      v_source_id,
      v_is_primary,
      COALESCE((location->>'is_oa')::boolean, false),
      location->>'pdf_url',
      location->>'landing_page_url',
      location->>'version'
    )
    ON CONFLICT (work_id, source_id) DO NOTHING;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to extract references from openalex_data.referenced_works array
-- referenced_works contains full URLs like "https://openalex.org/W2741809807"
CREATE OR REPLACE FUNCTION extract_work_references(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  ref_url TEXT;
  ref_work_id TEXT;
BEGIN
  FOR ref_url IN SELECT jsonb_array_elements_text(p_openalex_data->'referenced_works')
  LOOP
    ref_work_id := extract_openalex_id(ref_url);
    IF ref_work_id IS NOT NULL THEN
      INSERT INTO work_references (citing_work_id, referenced_work_id)
      VALUES (p_work_id, ref_work_id)
      ON CONFLICT (citing_work_id, referenced_work_id) DO NOTHING;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to extract related works from openalex_data.related_works array
CREATE OR REPLACE FUNCTION extract_work_related(p_work_id TEXT, p_openalex_data JSONB)
RETURNS VOID AS $$
DECLARE
  related_url TEXT;
  related_id TEXT;
BEGIN
  FOR related_url IN SELECT jsonb_array_elements_text(p_openalex_data->'related_works')
  LOOP
    related_id := extract_openalex_id(related_url);
    IF related_id IS NOT NULL THEN
      INSERT INTO work_related (work_id, related_work_id)
      VALUES (p_work_id, related_id)
      ON CONFLICT (work_id, related_work_id) DO NOTHING;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql;
