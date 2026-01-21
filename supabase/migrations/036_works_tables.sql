-- Migration Part 1: Create core tables
-- IDs are stored as short OpenAlex IDs (e.g., W2741809807, A123456, S789012)

-- Drop if exists to ensure clean state
DROP TABLE IF EXISTS work_stats CASCADE;
DROP TABLE IF EXISTS work_interactions CASCADE;
DROP TABLE IF EXISTS project_works CASCADE;
DROP TABLE IF EXISTS work_related CASCADE;
DROP TABLE IF EXISTS work_references CASCADE;
DROP TABLE IF EXISTS work_sources CASCADE;
DROP TABLE IF EXISTS work_authors CASCADE;
DROP TABLE IF EXISTS sources CASCADE;
DROP TABLE IF EXISTS authors CASCADE;
DROP TABLE IF EXISTS works CASCADE;

-- Works table (replaces papers)
-- ID format: W2741809807 (short OpenAlex ID, not full URL)
CREATE TABLE works (
  id TEXT PRIMARY KEY,
  doi TEXT,
  title TEXT NOT NULL,
  abstract TEXT,
  publication_date DATE,
  publication_year INTEGER,
  type TEXT,
  language TEXT,
  cited_by_count INTEGER DEFAULT 0,
  is_retracted BOOLEAN DEFAULT FALSE,
  is_oa BOOLEAN DEFAULT FALSE,
  oa_status TEXT,
  oa_url TEXT,
  pdf_url TEXT,
  openalex_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Authors table
-- ID format: A5023888391 (short OpenAlex ID)
CREATE TABLE authors (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  orcid TEXT,
  works_count INTEGER DEFAULT 0,
  cited_by_count INTEGER DEFAULT 0,
  openalex_data JSONB,
  last_updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sources table (journals, repositories, conferences)
-- ID format: S1234567 (short OpenAlex ID)
CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  type TEXT,
  issn_l TEXT,
  host_organization TEXT,
  host_organization_name TEXT,
  openalex_data JSONB,
  last_updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Junction table: work_authors (many-to-many)
CREATE TABLE work_authors (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  author_id TEXT REFERENCES authors(id) ON DELETE CASCADE,
  author_position TEXT,
  is_corresponding BOOLEAN DEFAULT FALSE,
  raw_author_name TEXT,
  raw_affiliation_string TEXT,
  PRIMARY KEY (work_id, author_id)
);

-- Junction table: work_sources (many-to-many for locations)
CREATE TABLE work_sources (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  source_id TEXT REFERENCES sources(id) ON DELETE CASCADE,
  is_primary BOOLEAN DEFAULT FALSE,
  is_oa BOOLEAN DEFAULT FALSE,
  pdf_url TEXT,
  landing_page_url TEXT,
  version TEXT,
  PRIMARY KEY (work_id, source_id)
);

-- Junction table: work_references (citations from referenced_works in openalex_data)
-- referenced_work_id may not exist in works table (external references)
CREATE TABLE work_references (
  citing_work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  referenced_work_id TEXT NOT NULL,
  PRIMARY KEY (citing_work_id, referenced_work_id)
);

-- Junction table: work_related (from related_works in openalex_data)
CREATE TABLE work_related (
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  related_work_id TEXT NOT NULL,
  PRIMARY KEY (work_id, related_work_id)
);

-- Project works junction table
CREATE TABLE project_works (
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (project_id, work_id)
);

-- Work interactions
CREATE TABLE work_interactions (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  work_id TEXT REFERENCES works(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('hot', 'skip', 'bookmark')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, work_id)
);

-- Work stats
CREATE TABLE work_stats (
  work_id TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
  hot_count INTEGER DEFAULT 0,
  skip_count INTEGER DEFAULT 0,
  bookmark_count INTEGER DEFAULT 0,
  impression_count INTEGER DEFAULT 0,
  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_works_doi ON works(doi) WHERE doi IS NOT NULL;
CREATE INDEX idx_works_publication_date ON works(publication_date DESC);
CREATE INDEX idx_works_publication_year ON works(publication_year DESC);
CREATE INDEX idx_works_cited_by_count ON works(cited_by_count DESC);
CREATE INDEX idx_works_type ON works(type);
CREATE INDEX idx_works_is_oa ON works(is_oa);
CREATE INDEX idx_works_last_updated ON works(last_updated_at DESC);

CREATE INDEX idx_authors_display_name ON authors(display_name);
CREATE INDEX idx_authors_orcid ON authors(orcid) WHERE orcid IS NOT NULL;

CREATE INDEX idx_sources_display_name ON sources(display_name);
CREATE INDEX idx_sources_type ON sources(type);

CREATE INDEX idx_work_authors_author ON work_authors(author_id);
CREATE INDEX idx_work_sources_source ON work_sources(source_id);
CREATE INDEX idx_work_references_referenced ON work_references(referenced_work_id);
CREATE INDEX idx_work_related_related ON work_related(related_work_id);

CREATE INDEX idx_project_works_project ON project_works(project_id);
CREATE INDEX idx_project_works_work ON project_works(work_id);
CREATE INDEX idx_work_interactions_user_action ON work_interactions(user_id, action);
