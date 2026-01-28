-- Create user streaks table for gamification
create table if not exists user_streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  current_streak int not null default 0,
  longest_streak int not null default 0,
  last_swipe_date date,
  total_swipes int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS
alter table user_streaks enable row level security;

-- Users can view/update only their own streaks
drop policy if exists "Users can view own streaks" on user_streaks;
create policy "Users can view own streaks"
  on user_streaks for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own streaks" on user_streaks;
create policy "Users can insert own streaks"
  on user_streaks for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own streaks" on user_streaks;
create policy "Users can update own streaks"
  on user_streaks for update
  using (auth.uid() = user_id);

-- Create index for performance
create index if not exists idx_user_streaks_user_id on user_streaks(user_id);
create index if not exists idx_user_streaks_current_streak on user_streaks(current_streak desc);
