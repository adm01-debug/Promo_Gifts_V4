-- ================================================================
-- fix_favorites_bugs_all
-- BUG-DB-1: restore_favorite_from_trash data loss on conflict
-- BUG-DB-2: purge_favorite_trash_old TOO_MANY_ROWS crash
-- BUG-DB-3: Missing expires_at / original_id indexes on trash
-- BUG-DB-4: user_favorites INSERT policy allows anon role
-- BUG-DB-5/6: move_favorites_to_trash double-inserts to trash
-- NEW:       get_favorite_list_counts RPC (efficient GROUP BY)
-- ================================================================

-- ================================================================
-- Recuperacao 2026-12-12: este arquivo estava marcado como pendente havia
-- meses. Blocos que ja foram SUPERADOS em producao por trabalho posterior nao
-- sao reaplicados (veriam regressao). Ficou so o que ainda falta de verdade:
--
--   BUG-DB-1  restore_favorite_from_trash  -> JA corrigido em producao
--     (funcao viva tem _fallback_list_id DEFAULT NULL e ensure_default_favorite_list;
--      reaplicar o corpo antigo de 2 parametros REMOVERIA o fallback)
--   BUG-DB-2  purge_favorite_trash_old    -> aplicado abaixo (TTL por expires_at)
--   BUG-DB-3  indices expires_at/original_id -> aplicado abaixo (IF NOT EXISTS)
--   BUG-DB-4  user_favorites INSERT {public} -> aplicado abaixo (TO authenticated)
--   BUG-DB-5/6 move_favorites_to_trash    -> aplicado abaixo (trg_fi_soft_delete existe)
--   NEW       get_favorite_list_counts    -> JA corrigido em producao (versao viva
--     faz LEFT JOIN para listas vazias + guard is_admin_or_above; a do arquivo e anterior)
-- ================================================================

-- BUG-DB-2: purge_favorite_trash_old crashed with TOO_MANY_ROWS
-- when more than one expired row existed because of "RETURNING 1 INTO v_count"
CREATE OR REPLACE FUNCTION public.purge_favorite_trash_old()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  DELETE FROM public.favorite_items_trash
  WHERE expires_at < now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- BUG-DB-3: Add indexes that were missing on favorite_items_trash
-- (a) Speeds up scheduled TTL cleanup queries
CREATE INDEX IF NOT EXISTS idx_fit_expires_at
  ON public.favorite_items_trash(expires_at)
  WHERE expires_at IS NOT NULL;

-- (b) Speeds up undo-toast lookup by original_id (used in removeItem onSuccess)
CREATE INDEX IF NOT EXISTS idx_fit_user_original
  ON public.favorite_items_trash(user_id, original_id)
  WHERE original_id IS NOT NULL;

-- BUG-DB-4: user_favorites INSERT policy was using {public} role (includes anon)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename  = 'user_favorites'
       AND policyname = 'users_create_own_favorites'
  ) THEN
    EXECUTE 'DROP POLICY users_create_own_favorites ON public.user_favorites';
  END IF;
END
$$;
CREATE POLICY users_create_own_favorites
  ON public.user_favorites
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

-- BUG-DB-5/6: Simplify move_favorites_to_trash - let trigger handle trash insertion
-- Old version did CTE delete (triggering soft-delete) + explicit insert = double entries
CREATE OR REPLACE FUNCTION public.move_favorites_to_trash(_item_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF _item_ids IS NULL OR array_length(_item_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;
  -- Deleting rows fires trg_fi_soft_delete → fn_favorite_items_soft_delete → trash
  DELETE FROM public.favorite_items
   WHERE id = ANY(_item_ids)
     AND user_id = auth.uid();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
EXCEPTION WHEN OTHERS THEN
  RETURN 0;
END;
$$;

-- get_favorite_list_counts: NAO reaplicar (versao viva e superior ? LEFT JOIN +
-- guard is_admin_or_above; a do arquivo devolveria menos linhas e enfraqueceria a
-- autorizacao). Ver pg_get_functiondef em producao.
