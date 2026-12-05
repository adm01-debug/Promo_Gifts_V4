-- Migration: 20261205013000_revoke_anon_exec_fn_variant_stock_freshness
-- Rollback: supabase/rollbacks/20261205013000_rollback.sql
--
-- Causa (medida em producao, 2026-12-05):
--   A migration 20261204150000 criou public.fn_variant_stock_freshness como
--   SECURITY DEFINER. O `REVOKE ALL ... FROM PUBLIC` dela NAO removeu o grant
--   nominal de `anon` — `proacl` ficou com `anon=X/postgres`, ou seja, a chave
--   anonima do frontend continuava executando uma SECURITY DEFINER. O gate
--   `check-secdef-anon-drift.mjs` acusou corretamente:
--     🚨 1 SECURITY DEFINER exposta(s) para anon SEM revisão:
--        - public.fn_variant_stock_freshness(p_variant_ids uuid[])
--
--   Risco real: com SECURITY DEFINER a funcao roda como `postgres` e ignora a
--   RLS das tabelas que le (supplier_products_raw, product_variants). Chamada
--   anonima poderia usar o `p_variant_ids` para inferir idade de estoque de
--   variantes sem vinculo com o catalogo publico.
--
-- Correcao: revoga EXECUTE de `anon` e de `PUBLIC`, mantendo apenas
--   `authenticated` e `service_role`. Reversivel; nao toca dados.

REVOKE ALL ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM PUBLIC;

DO $$
BEGIN
  -- Roles do Supabase podem nao existir num banco efemero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_variant_stock_freshness(uuid[]) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_variant_stock_freshness(uuid[]) TO service_role;
  END IF;
END
$$;

COMMENT ON FUNCTION public.fn_variant_stock_freshness(uuid[]) IS
  'Frescor de estoque por variante (P0 #44). SECURITY DEFINER; EXECUTE restrito a authenticated e service_role (anon revogado em 20261205013000).';
