-- Migration: fix_favorites_security_position
-- 2026-06-21
--
-- 1. SECURITY FIX: get_favorite_list_counts must verify caller is the requested user.
--    Previous version allowed any authenticated user to read another user's list counts
--    by passing an arbitrary _user_id (SECURITY DEFINER with no auth.uid() guard).
--
-- 2. POSITION: Add atomic position assignment trigger for favorite_lists table.
--    favorite_items already has trg_fi_assign_position; favorite_lists lacked one,
--    leaving position = client-supplied value (race between concurrent create calls).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Secure get_favorite_list_counts
-- ─────────────────────────────────────────────────────────────────────────────
-- get_favorite_list_counts: NAO reaplicar o corpo deste arquivo. Medido em
-- 2026-12-12, a funcao viva e SUPERIOR a esta e ja contem a correcao descrita no
-- cabecalho: assinatura (_user_id uuid DEFAULT NULL), LEFT JOIN para devolver
-- listas vazias e guard `_user_id = auth.uid() OR is_admin_or_above(auth.uid())`.
-- Reaplicar aqui removeria o DEFAULT (cannot remove parameter defaults) e
-- degradaria o resultado (inner join). O item 1 deste arquivo ja esta cumprido.


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Atomic position for favorite_lists
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_favorite_lists_assign_position()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int;
BEGIN
  -- Assign position = current max + 1 for this user, ignoring client-supplied value
  SELECT COALESCE(MAX(position), -1) + 1
    INTO v_max
    FROM public.favorite_lists
   WHERE user_id = NEW.user_id;
  NEW.position := v_max;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fl_assign_position ON public.favorite_lists;
CREATE TRIGGER trg_fl_assign_position
  BEFORE INSERT ON public.favorite_lists
  FOR EACH ROW EXECUTE FUNCTION public.fn_favorite_lists_assign_position();
