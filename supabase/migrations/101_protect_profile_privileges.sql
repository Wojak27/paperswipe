-- Stop users from granting themselves admin or Pro.
--
-- RLS lets a user update their own profiles row ("own profile" FOR ALL, "Users
-- can update their own profile"), and RLS is row-level only: nothing restricted
-- WHICH columns they could change. Any signed-in user could run
--
--   update profiles set role = 'admin', subscription_tier = 'pro' where user_id = auth.uid()
--
-- with the public anon key, and every admin check in the app trusts that column.
-- Deleting the row and re-inserting it with role = 'admin' worked as well.
--
-- DEPLOY ORDER: apply this AFTER deploying the application code that writes
-- subscription fields with the service-role client (stripe/verify-session,
-- stripe/success, promo/redeem). Older code wrote them with the user's own
-- client, which this trigger rejects.

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- NULL when there is no API request context: migrations, auth triggers
  -- (handle_new_user, check_admin_email), cron, direct connections.
  v_role text := NULLIF(auth.role(), '');
BEGIN
  IF v_role IS NULL OR v_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Existing admins keep the ability to manage accounts. is_admin() reads the
  -- stored row, so a user cannot pass this check by setting role in the same
  -- statement.
  IF public.is_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- A user creating their own row always starts unprivileged.
    NEW.role := 'user';
    NEW.subscription_tier := 'free';
    NEW.subscription_status := NULL;
    NEW.stripe_customer_id := NULL;
    NEW.stripe_subscription_id := NULL;
    NEW.max_storage_bytes := NULL;
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.subscription_tier IS DISTINCT FROM OLD.subscription_tier
     OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
     OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
     OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
     OR NEW.max_storage_bytes IS DISTINCT FROM OLD.max_storage_bytes
  THEN
    RAISE EXCEPTION 'role, subscription and billing fields cannot be changed by the account owner'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER protect_profile_privileged_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Promo codes: stop anyone with the anon key from listing every active code.
-- Redemption goes through claim_promo_code() (service role); a user only needs
-- to read the codes they have already redeemed (settings page).
DROP POLICY IF EXISTS "Anyone can view active promo codes" ON public.promo_codes;
DROP POLICY IF EXISTS "Users can view promo codes they redeemed" ON public.promo_codes;
CREATE POLICY "Users can view promo codes they redeemed"
  ON public.promo_codes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_promo_codes u
      WHERE u.code = promo_codes.code AND u.user_id = auth.uid()
    )
  );

-- Redemption rows are written by claim_promo_code() only.
DROP POLICY IF EXISTS "Users can redeem promo codes" ON public.user_promo_codes;
