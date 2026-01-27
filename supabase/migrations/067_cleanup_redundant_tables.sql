-- Migration 067: Cleanup Redundant Tables
-- Removes legacy tables that are no longer used

-- ============================================================================
-- PART 1: Remove legacy slate/interaction tables
-- ============================================================================

DROP TABLE IF EXISTS daily_slates CASCADE;
DROP TABLE IF EXISTS seed_sets CASCADE;
DROP TABLE IF EXISTS user_slates CASCADE;

-- Legacy interactions (data migrated to work_interactions in 039)
DROP TABLE IF EXISTS interactions CASCADE;

-- Legacy project papers (data migrated to project_works in 039)
DROP TABLE IF EXISTS project_papers CASCADE;

-- ============================================================================
-- PART 2: Remove alert system (not implemented)
-- ============================================================================

DROP TABLE IF EXISTS alert_feed_queue CASCADE;
DROP TABLE IF EXISTS alert_papers CASCADE;
DROP TABLE IF EXISTS scholar_alerts CASCADE;

-- Drop alert-related functions and triggers
DROP FUNCTION IF EXISTS check_alert_limit() CASCADE;
DROP FUNCTION IF EXISTS update_scholar_alerts_updated_at() CASCADE;

-- ============================================================================
-- PART 3: Remove legacy recommendation tables
-- ============================================================================

-- Paper stats (replaced by work_stats)
DROP TABLE IF EXISTS paper_stats CASCADE;

-- Paper embeddings (Pro feature - not currently used)
DROP TABLE IF EXISTS paper_embeddings CASCADE;

-- Paper cooccurrence (collaborative filtering - not used)
DROP TABLE IF EXISTS paper_cooccurrence CASCADE;

-- Drop related functions
DROP FUNCTION IF EXISTS match_papers(vector, float, int) CASCADE;

-- ============================================================================
-- PART 4: Remove legacy tagging system
-- ============================================================================

DROP TABLE IF EXISTS paper_tags CASCADE;
DROP TABLE IF EXISTS user_tags CASCADE;
DROP TABLE IF EXISTS default_tags CASCADE;

-- ============================================================================
-- PART 5: Cleanup orphaned functions
-- ============================================================================

-- Remove impression trigger function if exists
DROP FUNCTION IF EXISTS set_impression_date() CASCADE;

-- Remove papers-related functions (triggers auto-dropped with tables via CASCADE)
DROP FUNCTION IF EXISTS papers_tsv_trigger() CASCADE;

-- ============================================================================
-- PART 6: Remove legacy papers table
-- ============================================================================

DROP TABLE IF EXISTS papers CASCADE;

-- ============================================================================
-- PART 7: Tables being kept (for reference)
-- ============================================================================
-- user_impressions - Tracks shown papers
-- category_exploration - Thompson sampling for recommendations
-- project_storage_usage - Storage tracking
-- works - Primary paper/work table
-- work_interactions - User interactions
-- work_stats - Aggregated statistics
-- project_works - User project collections
-- profiles - User profiles
