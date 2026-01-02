create table if not exists blocked_pdf_domains (
  domain text primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  last_error_code integer,
  error_count integer default 1,
  notes text
);

-- Turn on security
alter table blocked_pdf_domains enable row level security;

-- Allow public read access (so clients could theoretically check, or anon server client)
create policy "Allow public read access"
  on blocked_pdf_domains for select
  using ( true );

-- Allow service role full access
create policy "Allow service role full access"
  on blocked_pdf_domains
  using ( true )
  with check ( true );
