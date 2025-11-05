-- Add preferences column to profiles table for storing user UI preferences
-- This will store preferences as JSON, e.g., {"layout": "list-left"}

-- Add preferences column
ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS preferences jsonb DEFAULT '{}';

-- Add GIN index for efficient JSONB queries
CREATE INDEX IF NOT EXISTS idx_profiles_preferences ON profiles USING gin(preferences);

-- Comment for documentation
COMMENT ON COLUMN profiles.preferences IS 'User UI preferences stored as JSONB (e.g., layout preferences, theme settings)';
