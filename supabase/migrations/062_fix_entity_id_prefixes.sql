-- Migration: Fix entity ID prefixes
-- OpenAlex URLs like https://openalex.org/keywords/machine-learning were being
-- extracted as "keywords/machine-learning" instead of just "machine-learning"

-- Update the extract_openalex_id function to strip entity type prefixes
CREATE OR REPLACE FUNCTION extract_openalex_id(full_url TEXT)
RETURNS TEXT AS $$
BEGIN
  IF full_url IS NULL THEN
    RETURN NULL;
  END IF;
  -- Extract ID from URL like:
  -- https://openalex.org/W2741809807 -> W2741809807
  -- https://openalex.org/keywords/machine-learning -> machine-learning
  -- https://openalex.org/subfields/1702 -> 1702
  RETURN regexp_replace(
    full_url,
    '^https://openalex\.org/(keywords/|subfields/|fields/|domains/|topics/|concepts/)?',
    ''
  );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Drop foreign key constraints temporarily
ALTER TABLE work_keywords DROP CONSTRAINT IF EXISTS work_keywords_keyword_id_fkey;
ALTER TABLE work_topics DROP CONSTRAINT IF EXISTS work_topics_topic_id_fkey;
ALTER TABLE work_concepts DROP CONSTRAINT IF EXISTS work_concepts_concept_id_fkey;
ALTER TABLE topics DROP CONSTRAINT IF EXISTS topics_subfield_id_fkey;
ALTER TABLE subfields DROP CONSTRAINT IF EXISTS subfields_field_id_fkey;
ALTER TABLE fields DROP CONSTRAINT IF EXISTS fields_domain_id_fkey;

-- Fix all IDs by stripping prefixes

-- Keywords
UPDATE keywords SET id = regexp_replace(id, '^keywords/', '') WHERE id LIKE 'keywords/%';
UPDATE work_keywords SET keyword_id = regexp_replace(keyword_id, '^keywords/', '') WHERE keyword_id LIKE 'keywords/%';

-- Topics
UPDATE topics SET id = regexp_replace(id, '^topics/', '') WHERE id LIKE 'topics/%';
UPDATE work_topics SET topic_id = regexp_replace(topic_id, '^topics/', '') WHERE topic_id LIKE 'topics/%';

-- Concepts
UPDATE concepts SET id = regexp_replace(id, '^concepts/', '') WHERE id LIKE 'concepts/%';
UPDATE work_concepts SET concept_id = regexp_replace(concept_id, '^concepts/', '') WHERE concept_id LIKE 'concepts/%';

-- Subfields
UPDATE subfields SET id = regexp_replace(id, '^subfields/', '') WHERE id LIKE 'subfields/%';
UPDATE topics SET subfield_id = regexp_replace(subfield_id, '^subfields/', '') WHERE subfield_id LIKE 'subfields/%';

-- Fields
UPDATE fields SET id = regexp_replace(id, '^fields/', '') WHERE id LIKE 'fields/%';
UPDATE subfields SET field_id = regexp_replace(field_id, '^fields/', '') WHERE field_id LIKE 'fields/%';

-- Domains
UPDATE domains SET id = regexp_replace(id, '^domains/', '') WHERE id LIKE 'domains/%';
UPDATE fields SET domain_id = regexp_replace(domain_id, '^domains/', '') WHERE domain_id LIKE 'domains/%';

-- Recreate foreign key constraints
ALTER TABLE work_keywords ADD CONSTRAINT work_keywords_keyword_id_fkey
  FOREIGN KEY (keyword_id) REFERENCES keywords(id) ON DELETE CASCADE;

ALTER TABLE work_topics ADD CONSTRAINT work_topics_topic_id_fkey
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE;

ALTER TABLE work_concepts ADD CONSTRAINT work_concepts_concept_id_fkey
  FOREIGN KEY (concept_id) REFERENCES concepts(id) ON DELETE CASCADE;

ALTER TABLE topics ADD CONSTRAINT topics_subfield_id_fkey
  FOREIGN KEY (subfield_id) REFERENCES subfields(id);

ALTER TABLE subfields ADD CONSTRAINT subfields_field_id_fkey
  FOREIGN KEY (field_id) REFERENCES fields(id);

ALTER TABLE fields ADD CONSTRAINT fields_domain_id_fkey
  FOREIGN KEY (domain_id) REFERENCES domains(id);
