-- Migration: Grant public access to normalized entity tables
-- These tables should be readable by anon and authenticated users

-- Grant SELECT on entity tables
GRANT SELECT ON institutions TO anon, authenticated;
GRANT SELECT ON domains TO anon, authenticated;
GRANT SELECT ON fields TO anon, authenticated;
GRANT SELECT ON subfields TO anon, authenticated;
GRANT SELECT ON topics TO anon, authenticated;
GRANT SELECT ON keywords TO anon, authenticated;
GRANT SELECT ON concepts TO anon, authenticated;
GRANT SELECT ON funders TO anon, authenticated;
GRANT SELECT ON awards TO anon, authenticated;

-- Grant SELECT on junction tables
GRANT SELECT ON author_institutions TO anon, authenticated;
GRANT SELECT ON work_topics TO anon, authenticated;
GRANT SELECT ON work_keywords TO anon, authenticated;
GRANT SELECT ON work_concepts TO anon, authenticated;
GRANT SELECT ON work_funders TO anon, authenticated;
GRANT SELECT ON work_awards TO anon, authenticated;
