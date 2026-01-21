-- Migration: Disable RLS on works-related tables
-- The original papers table had NO RLS (completely unrestricted)
-- Works and related tables should have the same behavior

-- Disable RLS on works table
ALTER TABLE works DISABLE ROW LEVEL SECURITY;

-- Disable RLS on authors table (public data)
ALTER TABLE authors DISABLE ROW LEVEL SECURITY;

-- Disable RLS on sources table (public data)
ALTER TABLE sources DISABLE ROW LEVEL SECURITY;

-- Disable RLS on junction tables
ALTER TABLE work_authors DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_sources DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_references DISABLE ROW LEVEL SECURITY;
ALTER TABLE work_related DISABLE ROW LEVEL SECURITY;

-- Note: work_interactions and project_works still have RLS enabled
-- because they contain user-specific data that should be protected
