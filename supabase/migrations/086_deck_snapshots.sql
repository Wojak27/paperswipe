-- Add snapshot columns to decks for cross-device paper persistence
-- snapshot_ids: ordered list of OpenAlex paper IDs currently in the deck
-- snapshot_page: last fetched page number (for pagination when fetching more)
-- snapshot_exhausted: true when OpenAlex has no more results for this deck's queries

ALTER TABLE public.decks ADD COLUMN IF NOT EXISTS snapshot_ids TEXT[] DEFAULT '{}';
ALTER TABLE public.decks ADD COLUMN IF NOT EXISTS snapshot_page INTEGER DEFAULT 1;
ALTER TABLE public.decks ADD COLUMN IF NOT EXISTS snapshot_exhausted BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN public.decks.snapshot_ids IS 'Ordered list of OpenAlex paper IDs in the deck snapshot';
COMMENT ON COLUMN public.decks.snapshot_page IS 'Last fetched page number for OpenAlex pagination';
COMMENT ON COLUMN public.decks.snapshot_exhausted IS 'True when no more results available from OpenAlex';
