-- Strip unnecessary fields from works.openalex_data JSONB to reduce storage.
-- These fields are never read at runtime, already in dedicated columns,
-- or extracted to normalized tables via RPC functions.
--
-- NOTE: The actual stripping is run via the Supabase SQL Editor (outside a
-- transaction) because the batched UPDATE generates too much WAL for a single
-- migration transaction. See scripts/strip_openalex_phase1.sql.
--
-- This migration is intentionally a no-op so it gets recorded as applied.
SELECT 1;
