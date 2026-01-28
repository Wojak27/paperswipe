-- Create a table for storing system/job logs
create table if not exists job_logs (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  level text check (level in ('info', 'warn', 'error')) not null,
  source text not null, -- e.g., 'ingest', 'download-pdfs'
  message text not null,
  metadata jsonb -- For storing extra details like paper_ids, counts, error stacks
);

-- Enable RLS
alter table job_logs enable row level security;

-- Note: Admin policy will be created in 050_fix_admin_policies after role column exists
-- For now, service role bypasses RLS for inserting logs
