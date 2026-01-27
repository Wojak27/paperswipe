-- Migration 070: Remove paper_interactions table
-- Legacy table replaced by work_interactions

DROP TABLE IF EXISTS paper_interactions CASCADE;
