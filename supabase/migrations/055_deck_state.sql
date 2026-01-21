-- Add deck state columns for cross-device persistence
-- This allows users to resume their deck position from any device

ALTER TABLE public.decks ADD COLUMN IF NOT EXISTS current_index INTEGER DEFAULT 0;
ALTER TABLE public.decks ADD COLUMN IF NOT EXISTS feed_mode TEXT DEFAULT 'new';

-- Add comment explaining the columns
COMMENT ON COLUMN public.decks.current_index IS 'Current paper index in the deck for resuming position';
COMMENT ON COLUMN public.decks.feed_mode IS 'Feed mode preference for this deck (new, relevant, smart, related, references)';
