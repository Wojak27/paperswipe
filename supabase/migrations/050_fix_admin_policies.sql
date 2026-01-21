-- Fix infinite recursion in admin RLS policies
-- The problem: policies on 'profiles' were querying 'profiles' itself, causing infinite recursion
-- Solution: Use a SECURITY DEFINER function that bypasses RLS to check admin status

-- Drop the problematic policies
drop policy if exists "Admins can view all profiles" on profiles;
drop policy if exists "Admins can update profiles" on profiles;

-- Create a helper function that checks if current user is admin
-- SECURITY DEFINER allows this function to bypass RLS when checking the profiles table
create or replace function is_admin()
returns boolean as $$
begin
  return exists (
    select 1 from profiles
    where user_id = auth.uid()
    and role = 'admin'
  );
end;
$$ language plpgsql security definer;

-- Recreate admin policies using the helper function
create policy "Admins can view all profiles"
  on profiles for select
  using (is_admin());

create policy "Admins can update profiles"
  on profiles for update
  using (is_admin());

-- Update other admin policies to use the same pattern
-- Drop and recreate admin_emails policies
drop policy if exists "Admins can view admin emails" on admin_emails;
drop policy if exists "Admins can insert admin emails" on admin_emails;
drop policy if exists "Admins can delete admin emails" on admin_emails;

create policy "Admins can view admin emails"
  on admin_emails for select
  using (is_admin());

create policy "Admins can insert admin emails"
  on admin_emails for insert
  with check (is_admin());

create policy "Admins can delete admin emails"
  on admin_emails for delete
  using (is_admin());

-- Drop and recreate promo_codes admin policies
drop policy if exists "Admins can insert promo codes" on promo_codes;
drop policy if exists "Admins can update promo codes" on promo_codes;
drop policy if exists "Admins can delete promo codes" on promo_codes;

create policy "Admins can insert promo codes"
  on promo_codes for insert
  with check (is_admin());

create policy "Admins can update promo codes"
  on promo_codes for update
  using (is_admin());

create policy "Admins can delete promo codes"
  on promo_codes for delete
  using (is_admin());

-- Drop and recreate admin_audit_log policies
drop policy if exists "Admins can view audit logs" on admin_audit_log;
drop policy if exists "Admins can insert audit logs" on admin_audit_log;

create policy "Admins can view audit logs"
  on admin_audit_log for select
  using (is_admin());

create policy "Admins can insert audit logs"
  on admin_audit_log for insert
  with check (is_admin());
