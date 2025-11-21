-- Migration: Add 'lifetime' subscription tier
-- This allows users to have a one-time payment lifetime access tier

-- Drop the existing check constraint and add a new one with 'lifetime' included
ALTER TABLE profiles
DROP CONSTRAINT IF EXISTS profiles_subscription_tier_check;

ALTER TABLE profiles
ADD CONSTRAINT profiles_subscription_tier_check
CHECK (subscription_tier IN ('free', 'pro', 'lifetime'));
