-- Atomic promo-code redemption.
--
-- The redeem route used to read the code, check max_uses in application code,
-- then write the counter back with the caller's own (RLS-limited) client. Users
-- have no UPDATE policy on promo_codes, so that write silently changed nothing:
-- current_uses never moved and max_uses was never enforced. It was also a
-- check-then-write race.
--
-- This function does the whole redemption in one transaction, locking the code
-- row so concurrent redemptions cannot exceed max_uses. It is callable only by
-- the service role; /api/promo/redeem passes the authenticated user's id.
--
-- Additive: safe to apply before the application code that uses it is deployed.

CREATE OR REPLACE FUNCTION public.claim_promo_code(p_code text, p_user_id uuid)
RETURNS TABLE (status text, promo_type text, discount_percent integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_promo public.promo_codes%ROWTYPE;
BEGIN
  SELECT * INTO v_promo
  FROM public.promo_codes
  WHERE code = upper(btrim(p_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalid'::text, NULL::text, NULL::integer;
    RETURN;
  END IF;

  IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at < now() THEN
    RETURN QUERY SELECT 'expired'::text, v_promo.type, v_promo.discount_percent;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_promo_codes u
    WHERE u.user_id = p_user_id AND u.code = v_promo.code
  ) THEN
    RETURN QUERY SELECT 'already_redeemed'::text, v_promo.type, v_promo.discount_percent;
    RETURN;
  END IF;

  IF v_promo.max_uses IS NOT NULL AND COALESCE(v_promo.current_uses, 0) >= v_promo.max_uses THEN
    RETURN QUERY SELECT 'exhausted'::text, v_promo.type, v_promo.discount_percent;
    RETURN;
  END IF;

  INSERT INTO public.user_promo_codes (user_id, code) VALUES (p_user_id, v_promo.code);

  UPDATE public.promo_codes
  SET current_uses = COALESCE(current_uses, 0) + 1
  WHERE code = v_promo.code;

  IF v_promo.type = 'free_forever' THEN
    UPDATE public.profiles
    SET subscription_tier = 'pro', subscription_status = 'active'
    WHERE user_id = p_user_id;
  END IF;

  RETURN QUERY SELECT 'ok'::text, v_promo.type, v_promo.discount_percent;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_promo_code(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_promo_code(text, uuid) TO service_role;
