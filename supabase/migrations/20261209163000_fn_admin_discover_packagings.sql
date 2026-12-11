-- Migration: 20261209163000_fn_admin_discover_packagings
-- Ferramentas de embalagem do admin: recalcular compatibilidade produto x caixa pela tela.
--
-- Rollback: supabase/rollbacks/20261209163000_rollback.sql
-- (DROP FUNCTION public.fn_admin_discover_packagings(text,text,boolean) e devolve o EXECUTE de
-- anon/PUBLIC nas 4 funcoes de embalagem; nenhum dado e tocado.)
--
-- Causa: fn_auto_discover_all_compatible_packagings calcula o encaixe entre todos os produtos
-- ativos e todas as embalagens, grava em product_packaging_compatibility e marca a melhor opcao
-- como recomendada. Nunca teve chamador (so rodava a mao pelo MCP). E SECURITY INVOKER e a tabela
-- so tem policy de SELECT, entao nem authenticated consegue gravar: a tela nao tem como chama-la.
--
-- O que muda:
--   1. fn_admin_discover_packagings(p_min_fit_rating, p_config_type, p_only_missing): wrapper
--      SECURITY DEFINER para a tela /admin/embalagens/ferramentas. Guarda de papel dentro da
--      funcao (is_admin_or_above sobre auth.uid(); sem sessao ou sem papel = 42501) e validacao
--      dos parametros (22023). Devolve o jsonb da funcao original (inserted, ranked, limits_mm).
--      EXECUTE so para authenticated e service_role.
--   2. Higiene: tira anon/PUBLIC do EXECUTE de fn_auto_discover_all_compatible_packagings,
--      fn_find_compatible_packagings, fn_best_packaging_price e fn_count_products_by_packing.
--      Nenhuma delas tem chamador anonimo e as tabelas por baixo so leem para authenticated;
--      authenticated e service_role continuam com EXECUTE (o app logado chama as 3 de leitura).
--
-- Consumidor no front: src/hooks/products/usePackagingAdminTools.ts.

CREATE OR REPLACE FUNCTION public.fn_admin_discover_packagings(
  p_min_fit_rating text DEFAULT 'good',
  p_config_type text DEFAULT 'default',
  p_only_missing boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'forbidden: only admin can recalculate packaging compatibility'
      USING ERRCODE = '42501';
  END IF;

  IF p_min_fit_rating IS NULL OR p_min_fit_rating NOT IN ('tight', 'good', 'loose') THEN
    RAISE EXCEPTION 'invalid p_min_fit_rating: % (use tight, good or loose)', p_min_fit_rating
      USING ERRCODE = '22023';
  END IF;

  IF p_config_type IS NULL OR p_config_type NOT IN ('default', 'fragile', 'precision', 'bottles') THEN
    RAISE EXCEPTION 'invalid p_config_type: % (use default, fragile, precision or bottles)', p_config_type
      USING ERRCODE = '22023';
  END IF;

  RETURN public.fn_auto_discover_all_compatible_packagings(
    p_min_fit_rating,
    p_config_type,
    COALESCE(p_only_missing, true)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_admin_discover_packagings(text, text, boolean) IS
  'Admin: recalcula product_packaging_compatibility (encaixe tight/good/loose) chamando '
  'fn_auto_discover_all_compatible_packagings. SECURITY DEFINER porque a tabela so tem policy de '
  'SELECT; guarda is_admin_or_above(auth.uid()) dentro da funcao; EXECUTE so authenticated e '
  'service_role.';

REVOKE ALL ON FUNCTION public.fn_admin_discover_packagings(text, text, boolean) FROM PUBLIC;

DO $$
BEGIN
  -- Roles do Supabase podem nao existir num banco efemero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_admin_discover_packagings(text, text, boolean) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_best_packaging_price(uuid, integer) FROM anon;
    REVOKE ALL ON FUNCTION public.fn_count_products_by_packing() FROM anon;
  END IF;

  -- PUBLIC tambem concedia EXECUTE (anon herda de PUBLIC) em duas delas.
  REVOKE ALL ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.fn_best_packaging_price(uuid, integer) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.fn_count_products_by_packing() FROM PUBLIC;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_admin_discover_packagings(text, text, boolean) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_best_packaging_price(uuid, integer) TO authenticated;
    GRANT EXECUTE ON FUNCTION public.fn_count_products_by_packing() TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_admin_discover_packagings(text, text, boolean) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_auto_discover_all_compatible_packagings(text, text, boolean) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_find_compatible_packagings(uuid, integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_best_packaging_price(uuid, integer) TO service_role;
    GRANT EXECUTE ON FUNCTION public.fn_count_products_by_packing() TO service_role;
  END IF;
END
$$;
