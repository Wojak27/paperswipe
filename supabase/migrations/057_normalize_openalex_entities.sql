-- Migration: Normalize OpenAlex entities into dedicated tables
-- This creates tables for: institutions, topics (with hierarchy), keywords, concepts, funders, awards
-- Plus junction tables to link these entities to works

-- ============================================================================
-- ENTITY TABLES
-- ============================================================================

-- Institutions table (from authorships[].institutions[])
-- ID format: I12345678 (short OpenAlex ID)
CREATE TABLE institutions (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  ror TEXT,
  country_code TEXT,  -- ISO 3166-1 alpha-2 (geo data)
  type TEXT,          -- education, healthcare, company, etc.
  openalex_data JSONB,
  last_updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Topics hierarchy tables (OpenAlex uses 4-level hierarchy)
-- Domains (top level) - e.g., "Physical Sciences"
CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL
);

-- Fields (under domains) - e.g., "Computer Science"
CREATE TABLE fields (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  domain_id TEXT REFERENCES domains(id)
);

-- Subfields (under fields) - e.g., "Artificial Intelligence"
CREATE TABLE subfields (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  field_id TEXT REFERENCES fields(id)
);

-- Topics (lowest level) - e.g., "Deep Learning"
CREATE TABLE topics (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  subfield_id TEXT REFERENCES subfields(id),
  openalex_data JSONB
);

-- Keywords table
CREATE TABLE keywords (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL
);

-- Concepts table (legacy OpenAlex classification)
CREATE TABLE concepts (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  wikidata TEXT,
  level INTEGER  -- 0=root, 5=most specific
);

-- Funders table
CREATE TABLE funders (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  ror TEXT,
  openalex_data JSONB,
  last_updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Awards table
CREATE TABLE awards (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  funder_id TEXT REFERENCES funders(id),
  funder_award_id TEXT,  -- external award ID
  doi TEXT
);

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

-- Author-Institution relationships (from authorships)
-- Links author to institution for a specific work
CREATE TABLE author_institutions (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES authors(id) ON DELETE CASCADE,
  institution_id TEXT REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (work_id, author_id, institution_id)
);

-- Work-Topic relationships (with score)
CREATE TABLE work_topics (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  topic_id TEXT REFERENCES topics(id) ON DELETE CASCADE,
  score REAL,
  is_primary BOOLEAN DEFAULT FALSE,
  PRIMARY KEY (work_id, topic_id)
);

-- Work-Keyword relationships (with score)
CREATE TABLE work_keywords (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  keyword_id TEXT REFERENCES keywords(id) ON DELETE CASCADE,
  score REAL,
  PRIMARY KEY (work_id, keyword_id)
);

-- Work-Concept relationships (with score)
CREATE TABLE work_concepts (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  concept_id TEXT REFERENCES concepts(id) ON DELETE CASCADE,
  score REAL,
  PRIMARY KEY (work_id, concept_id)
);

-- Work-Funder relationships
CREATE TABLE work_funders (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  funder_id TEXT REFERENCES funders(id) ON DELETE CASCADE,
  PRIMARY KEY (work_id, funder_id)
);

-- Work-Award relationships
CREATE TABLE work_awards (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  award_id TEXT REFERENCES awards(id) ON DELETE CASCADE,
  PRIMARY KEY (work_id, award_id)
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Institution indexes
CREATE INDEX idx_institutions_country ON institutions(country_code);
CREATE INDEX idx_institutions_type ON institutions(type);
CREATE INDEX idx_institutions_ror ON institutions(ror) WHERE ror IS NOT NULL;
CREATE INDEX idx_institutions_display_name ON institutions(display_name);

-- Topic hierarchy indexes
CREATE INDEX idx_topics_subfield ON topics(subfield_id);
CREATE INDEX idx_topics_display_name ON topics(display_name);
CREATE INDEX idx_subfields_field ON subfields(field_id);
CREATE INDEX idx_subfields_display_name ON subfields(display_name);
CREATE INDEX idx_fields_domain ON fields(domain_id);
CREATE INDEX idx_fields_display_name ON fields(display_name);
CREATE INDEX idx_domains_display_name ON domains(display_name);

-- Keyword indexes
CREATE INDEX idx_keywords_display_name ON keywords(display_name);

-- Concept indexes
CREATE INDEX idx_concepts_level ON concepts(level);
CREATE INDEX idx_concepts_display_name ON concepts(display_name);
CREATE INDEX idx_concepts_wikidata ON concepts(wikidata) WHERE wikidata IS NOT NULL;

-- Funder indexes
CREATE INDEX idx_funders_display_name ON funders(display_name);
CREATE INDEX idx_funders_ror ON funders(ror) WHERE ror IS NOT NULL;

-- Award indexes
CREATE INDEX idx_awards_funder ON awards(funder_id);
CREATE INDEX idx_awards_display_name ON awards(display_name);

-- Junction table indexes
CREATE INDEX idx_author_institutions_author ON author_institutions(author_id);
CREATE INDEX idx_author_institutions_institution ON author_institutions(institution_id);

CREATE INDEX idx_work_topics_topic ON work_topics(topic_id);
CREATE INDEX idx_work_topics_primary ON work_topics(work_id) WHERE is_primary = TRUE;

CREATE INDEX idx_work_keywords_keyword ON work_keywords(keyword_id);

CREATE INDEX idx_work_concepts_concept ON work_concepts(concept_id);

CREATE INDEX idx_work_funders_funder ON work_funders(funder_id);

CREATE INDEX idx_work_awards_award ON work_awards(award_id);
