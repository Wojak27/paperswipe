-- Fix cited_papers format: Convert stringified JSON to proper JSONB
-- This script handles existing data that has stringified JSON like '{"id":"...","title":"..."}'

-- First, let's see what we're dealing with (diagnostic query)
-- Uncomment to run diagnostics:
-- SELECT id, title, cited_papers FROM papers WHERE cited_papers IS NOT NULL AND cited_papers != '[]'::jsonb LIMIT 5;

-- Update cited_papers: Parse stringified JSON elements
-- This handles the case where text[] contains stringified JSON objects
UPDATE papers
SET cited_papers = (
  SELECT jsonb_agg(
    CASE
      -- If element starts with '{', try to parse it as JSON
      WHEN elem::text LIKE '{%' THEN elem::text::jsonb
      -- Otherwise, wrap simple string as {id: string}
      ELSE jsonb_build_object('id', elem::text)
    END
  )
  FROM unnest(cited_papers::text[]) AS elem
)
WHERE cited_papers IS NOT NULL
  AND cited_papers != '[]'::jsonb
  AND cited_papers != '{}'::jsonb;

-- Verify the fix (diagnostic query)
-- Uncomment to verify:
-- SELECT id, title, cited_papers FROM papers WHERE cited_papers IS NOT NULL AND cited_papers != '[]'::jsonb LIMIT 5;
