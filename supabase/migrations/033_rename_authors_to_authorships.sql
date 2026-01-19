-- Rename 'authors' column to 'authorships' to match OpenAlex data structure
DO $$
BEGIN
  IF EXISTS(SELECT * FROM information_schema.columns WHERE table_name = 'papers' AND column_name = 'authors') THEN
    ALTER TABLE papers RENAME COLUMN authors TO authorships;
  END IF;
END $$;
-- Add 'openalex_data' column to store the entire OpenAlex object
ALTER TABLE papers ADD COLUMN IF NOT EXISTS openalex_data JSONB DEFAULT '{}'::jsonb;

-- Relax constraints to allow partial OpenAlex data
ALTER TABLE papers ALTER COLUMN abstract DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN pdf_url DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN abs_url DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN categories DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN authorships DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN published_at DROP NOT NULL;
ALTER TABLE papers ALTER COLUMN title DROP NOT NULL;
