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

-- Policies
-- Admins can read all logs
create policy "Admins can view job logs"
  on job_logs
  for select
  using (
    exists (
      select 1 from users
      where users.id = auth.uid()
      and users.is_admin = true
    )
  );

-- System (service role) can insert logs
-- We'll use service role key in API routes so no specific RLS needed for insert if bypass RLS is used, 
-- but explicit allow is safer if we ever drop service role context.
-- However, for cron jobs we use service key which bypasses RLS.
