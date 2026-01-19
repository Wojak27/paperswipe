-- Migration: Update profiles.feed_mode check constraint to include 'related' and 'references'

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_feed_mode_check;

ALTER TABLE profiles
  ADD CONSTRAINT profiles_feed_mode_check
  CHECK (feed_mode IN ('new', 'relevant', 'smart', 'related', 'references'));

COMMIT;
