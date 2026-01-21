-- Migration Part 2: RLS Policies

-- Works table: public read, service role write
ALTER TABLE works ENABLE ROW LEVEL SECURITY;

CREATE POLICY "works_public_read" ON works
  FOR SELECT USING (true);

CREATE POLICY "works_service_write" ON works
  FOR ALL USING (auth.role() = 'service_role');

-- Authors table: public read
ALTER TABLE authors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authors_public_read" ON authors
  FOR SELECT USING (true);

CREATE POLICY "authors_service_write" ON authors
  FOR ALL USING (auth.role() = 'service_role');

-- Sources table: public read
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sources_public_read" ON sources
  FOR SELECT USING (true);

CREATE POLICY "sources_service_write" ON sources
  FOR ALL USING (auth.role() = 'service_role');

-- Junction tables: public read
ALTER TABLE work_authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_authors_public_read" ON work_authors
  FOR SELECT USING (true);

CREATE POLICY "work_authors_service_write" ON work_authors
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "work_sources_public_read" ON work_sources
  FOR SELECT USING (true);

CREATE POLICY "work_sources_service_write" ON work_sources
  FOR ALL USING (auth.role() = 'service_role');

-- References and related tables: public read
ALTER TABLE work_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_related ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_references_public_read" ON work_references
  FOR SELECT USING (true);

CREATE POLICY "work_references_service_write" ON work_references
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "work_related_public_read" ON work_related
  FOR SELECT USING (true);

CREATE POLICY "work_related_service_write" ON work_related
  FOR ALL USING (auth.role() = 'service_role');

-- Project works: user owns through project
ALTER TABLE project_works ENABLE ROW LEVEL SECURITY;

CREATE POLICY "project_works_user_access" ON project_works
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_works.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Public read for published reading lists
CREATE POLICY "project_works_public_read" ON project_works
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM projects
      WHERE projects.id = project_works.project_id
      AND projects.is_public = true
    )
  );

-- Work interactions: user owns their interactions
ALTER TABLE work_interactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_interactions_own" ON work_interactions
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Work stats: public read
ALTER TABLE work_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_stats_public_read" ON work_stats
  FOR SELECT USING (true);

CREATE POLICY "work_stats_service_write" ON work_stats
  FOR ALL USING (auth.role() = 'service_role');
