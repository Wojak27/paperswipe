-- Add missing work_id indexes on tables that CASCADE delete from works.
-- Without these, each work deletion causes full table scans.

-- work_interactions: PK is (user_id, work_id), work_id is second - can't use PK
-- Already has idx_work_interactions_work_action from migration 092

-- project_works: PK is (project_id, work_id), work_id is second
CREATE INDEX IF NOT EXISTS idx_project_works_work_id ON project_works(work_id);

-- work_references: PK is (citing_work_id, referenced_work_id)
-- Already indexed on citing_work_id (first in PK), but add for referenced too
CREATE INDEX IF NOT EXISTS idx_work_references_citing ON work_references(citing_work_id);

-- work_related: PK is (work_id, related_work_id) - work_id first, OK

-- work_stats: PK is work_id - OK

-- work_embeddings: PK is work_id - OK

-- work_pdfs: PK is (work_id, pdf_hash) - work_id first, OK

-- reading_progress: PK is (user_id, work_id) - work_id second
-- Already has idx_reading_progress_work from migration 092

-- work_interactions: add plain work_id index for cascade
CREATE INDEX IF NOT EXISTS idx_work_interactions_work_id ON work_interactions(work_id);
