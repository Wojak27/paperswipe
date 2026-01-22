-- Migration: Backfill normalized entities from existing works
-- This extracts institutions, topics, keywords, concepts, and funders from
-- the openalex_data JSONB column of all existing works

DO $$
DECLARE
  work_record RECORD;
  processed_count INTEGER := 0;
  total_count INTEGER;
BEGIN
  -- Get total count for logging
  SELECT COUNT(*) INTO total_count
  FROM works
  WHERE openalex_data IS NOT NULL
    AND openalex_data != '{}'::jsonb;

  RAISE NOTICE 'Starting backfill of % works...', total_count;

  FOR work_record IN
    SELECT id, openalex_data
    FROM works
    WHERE openalex_data IS NOT NULL
      AND openalex_data != '{}'::jsonb
  LOOP
    -- First ensure authors exist (required for author_institutions FK)
    PERFORM extract_work_authors(work_record.id, work_record.openalex_data);

    -- Extract all entity types
    PERFORM extract_work_institutions(work_record.id, work_record.openalex_data);
    PERFORM extract_work_topics(work_record.id, work_record.openalex_data);
    PERFORM extract_work_keywords(work_record.id, work_record.openalex_data);
    PERFORM extract_work_concepts(work_record.id, work_record.openalex_data);
    PERFORM extract_work_funders(work_record.id, work_record.openalex_data);

    processed_count := processed_count + 1;

    -- Log progress every 100 works
    IF processed_count % 100 = 0 THEN
      RAISE NOTICE 'Processed % / % works...', processed_count, total_count;
    END IF;
  END LOOP;

  RAISE NOTICE 'Backfill complete. Processed % works.', processed_count;
END $$;

-- Log summary statistics
DO $$
DECLARE
  institution_count INTEGER;
  topic_count INTEGER;
  keyword_count INTEGER;
  concept_count INTEGER;
  funder_count INTEGER;
  award_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO institution_count FROM institutions;
  SELECT COUNT(*) INTO topic_count FROM topics;
  SELECT COUNT(*) INTO keyword_count FROM keywords;
  SELECT COUNT(*) INTO concept_count FROM concepts;
  SELECT COUNT(*) INTO funder_count FROM funders;
  SELECT COUNT(*) INTO award_count FROM awards;

  RAISE NOTICE 'Summary:';
  RAISE NOTICE '  Institutions: %', institution_count;
  RAISE NOTICE '  Topics: %', topic_count;
  RAISE NOTICE '  Keywords: %', keyword_count;
  RAISE NOTICE '  Concepts: %', concept_count;
  RAISE NOTICE '  Funders: %', funder_count;
  RAISE NOTICE '  Awards: %', award_count;
END $$;
