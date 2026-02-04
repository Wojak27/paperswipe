-- Add 'ultra' subscription tier (all pro features + AI chat)
ALTER TABLE profiles
DROP CONSTRAINT IF EXISTS profiles_subscription_tier_check;

ALTER TABLE profiles
ADD CONSTRAINT profiles_subscription_tier_check
CHECK (subscription_tier IN ('free', 'pro', 'lifetime', 'ultra'));
