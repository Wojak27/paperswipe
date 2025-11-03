-- Papers (store arXiv "base id" without version: e.g., 2501.01234)
create table if not exists papers (
  id text primary key,                -- arxiv base id
  version int default 1,
  title text not null,
  abstract text not null,
  authors jsonb not null,             -- ["A. Author", ...]
  categories text[] not null,
  published_at timestamptz not null,
  pdf_url text not null,
  abs_url text not null,
  code_url text,
  preview_url text,                   -- Supabase Storage image (optional)
  first_seen_at timestamptz not null default now()
);

-- Users
create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  seed_categories text[] default '{}',
  display_name text
);

-- User interactions (last action wins)
create table if not exists interactions (
  user_id uuid references auth.users(id) on delete cascade,
  paper_id text references papers(id) on delete cascade,
  action text not null check (action in ('hot','skip','bookmark')),
  created_at timestamptz not null default now(),
  primary key (user_id, paper_id)
);

-- Daily quotas (server authoritative)
create table if not exists user_quotas (
  user_id uuid references auth.users(id) on delete cascade,
  date date not null,
  rights_used int not null default 0,
  bookmarks_used int not null default 0,
  primary key (user_id, date)
);

-- Daily slates (deterministic deck per user/day)
create table if not exists daily_slates (
  user_id uuid references auth.users(id) on delete cascade,
  date date not null,
  paper_ids text[] not null,
  generated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- (Optional) Persisted seed sets for logged-in users
create table if not exists seed_sets (
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  arxiv_ids text[] not null,
  primary key (user_id, created_at)
);

-- RLS enable
alter table profiles enable row level security;
alter table interactions enable row level security;
alter table user_quotas enable row level security;
alter table daily_slates enable row level security;
alter table seed_sets enable row level security;

-- RLS: user owns their rows
create policy "own profile" on profiles
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own interactions" on interactions
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own quotas" on user_quotas
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own slates" on daily_slates
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own seeds" on seed_sets
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Indexes for performance
create index if not exists papers_categories_idx on papers using gin(categories);
create index if not exists papers_published_at_idx on papers(published_at desc);
create index if not exists interactions_user_action_idx on interactions(user_id, action);
create index if not exists user_quotas_date_idx on user_quotas(user_id, date);
