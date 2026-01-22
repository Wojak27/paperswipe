-- Migration: Row Level Security policies for normalized OpenAlex entities
-- All entity tables are publicly readable (same as works, authors, sources)
-- Writes are restricted to service_role (via API routes)

-- ============================================================================
-- ENABLE RLS ON ENTITY TABLES
-- ============================================================================

ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE subfields ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE funders ENABLE ROW LEVEL SECURITY;
ALTER TABLE awards ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- ENABLE RLS ON JUNCTION TABLES
-- ============================================================================

ALTER TABLE author_institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_keywords ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_concepts ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_funders ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_awards ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- PUBLIC READ POLICIES FOR ENTITY TABLES
-- ============================================================================

CREATE POLICY "Public read institutions" ON institutions
  FOR SELECT USING (true);

CREATE POLICY "Public read domains" ON domains
  FOR SELECT USING (true);

CREATE POLICY "Public read fields" ON fields
  FOR SELECT USING (true);

CREATE POLICY "Public read subfields" ON subfields
  FOR SELECT USING (true);

CREATE POLICY "Public read topics" ON topics
  FOR SELECT USING (true);

CREATE POLICY "Public read keywords" ON keywords
  FOR SELECT USING (true);

CREATE POLICY "Public read concepts" ON concepts
  FOR SELECT USING (true);

CREATE POLICY "Public read funders" ON funders
  FOR SELECT USING (true);

CREATE POLICY "Public read awards" ON awards
  FOR SELECT USING (true);

-- ============================================================================
-- PUBLIC READ POLICIES FOR JUNCTION TABLES
-- ============================================================================

CREATE POLICY "Public read author_institutions" ON author_institutions
  FOR SELECT USING (true);

CREATE POLICY "Public read work_topics" ON work_topics
  FOR SELECT USING (true);

CREATE POLICY "Public read work_keywords" ON work_keywords
  FOR SELECT USING (true);

CREATE POLICY "Public read work_concepts" ON work_concepts
  FOR SELECT USING (true);

CREATE POLICY "Public read work_funders" ON work_funders
  FOR SELECT USING (true);

CREATE POLICY "Public read work_awards" ON work_awards
  FOR SELECT USING (true);
