-- Add admin role to profiles
alter table profiles add column if not exists role text not null default 'user' check (role in ('user', 'admin'));

-- Create admin_emails table for whitelisting admin accounts
create table if not exists admin_emails (
  email text primary key,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

-- Enable RLS on admin_emails
alter table admin_emails enable row level security;

-- Only admins can view admin_emails
drop policy if exists "Admins can view admin emails" on admin_emails;
create policy "Admins can view admin emails"
  on admin_emails for select
  using (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Only admins can insert admin_emails
drop policy if exists "Admins can insert admin emails" on admin_emails;
create policy "Admins can insert admin emails"
  on admin_emails for insert
  with check (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Only admins can delete admin_emails
drop policy if exists "Admins can delete admin emails" on admin_emails;
create policy "Admins can delete admin emails"
  on admin_emails for delete
  using (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Function to auto-promote users with admin emails
create or replace function check_admin_email()
returns trigger as $$
begin
  -- Check if the user's email is in admin_emails
  if exists (select 1 from admin_emails where email = NEW.email) then
    update profiles set role = 'admin' where user_id = NEW.id;
  end if;
  return NEW;
end;
$$ language plpgsql security definer;

-- Trigger to check admin email on user creation
drop trigger if exists on_auth_user_created_check_admin on auth.users;
create trigger on_auth_user_created_check_admin
  after insert on auth.users
  for each row execute function check_admin_email();

-- Update RLS policies for promo_codes to allow admin management
drop policy if exists "Anyone can view active promo codes" on promo_codes;

create policy "Anyone can view active promo codes"
  on promo_codes for select
  using (
    (expires_at is null or expires_at > now())
    and (max_uses is null or current_uses < max_uses)
  );

drop policy if exists "Admins can insert promo codes" on promo_codes;
create policy "Admins can insert promo codes"
  on promo_codes for insert
  with check (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can update promo codes" on promo_codes;
create policy "Admins can update promo codes"
  on promo_codes for update
  using (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete promo codes" on promo_codes;
create policy "Admins can delete promo codes"
  on promo_codes for delete
  using (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Add policy for admins to view all profiles
drop policy if exists "Admins can view all profiles" on profiles;
create policy "Admins can view all profiles"
  on profiles for select
  using (
    exists (
      select 1 from profiles p
      where p.user_id = auth.uid()
      and p.role = 'admin'
    )
  );

-- Add policy for admins to update any profile (e.g., subscription tier)
drop policy if exists "Admins can update profiles" on profiles;
create policy "Admins can update profiles"
  on profiles for update
  using (
    exists (
      select 1 from profiles p
      where p.user_id = auth.uid()
      and p.role = 'admin'
    )
  );

-- Insert initial admin emails (replace with your actual admin emails)
-- Example: insert into admin_emails (email) values ('admin@example.com');
-- You can run this manually after migration with your actual admin email addresses

-- Create admin audit log table
create table if not exists admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references auth.users(id),
  action text not null,
  target_table text,
  target_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

-- Enable RLS on admin_audit_log
alter table admin_audit_log enable row level security;

-- Only admins can view audit logs
drop policy if exists "Admins can view audit logs" on admin_audit_log;
create policy "Admins can view audit logs"
  on admin_audit_log for select
  using (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Only admins can insert audit logs
drop policy if exists "Admins can insert audit logs" on admin_audit_log;
create policy "Admins can insert audit logs"
  on admin_audit_log for insert
  with check (
    exists (
      select 1 from profiles
      where profiles.user_id = auth.uid()
      and profiles.role = 'admin'
    )
  );

-- Create indexes for performance
create index if not exists idx_admin_audit_log_admin_user_id on admin_audit_log(admin_user_id);
create index if not exists idx_admin_audit_log_created_at on admin_audit_log(created_at desc);
create index if not exists idx_profiles_role on profiles(role);
