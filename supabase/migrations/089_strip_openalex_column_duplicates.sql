-- Strip fields from works.openalex_data that are duplicated in dedicated columns.
-- These fields are already stored as proper columns on the works table or are unused.
--
-- NOTE: The actual stripping is run via the Supabase SQL Editor (outside a
-- transaction) because the batched UPDATE generates too much WAL for a single
-- migration transaction. See scripts/strip_openalex_phase2.sql.
--
-- This migration is intentionally a no-op so it gets recorded as applied.
SELECT 1;
