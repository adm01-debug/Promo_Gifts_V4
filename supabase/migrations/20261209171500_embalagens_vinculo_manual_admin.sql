-- Migration: 20261209171500_embalagens_vinculo_manual_admin
-- Vínculo manual caixa <-> produto pelo admin (/admin/embalagens, botão "Vincular caixa").
--
-- Rollback: supabase/rollbacks/20261209170000_rollback.sql
-- (DROP das 2 policies e GRANT EXECUTE de volta para anon nas 2 funções; nenhum dado é tocado.)
--
-- Causa: a função public.fn_add_packaging_compatibility (SECURITY INVOKER) grava em
-- product_packaging_compatibility, mas a tabela só tem a policy de SELECT
-- (product_packaging_compatibility_public_read). Com RLS ligada e sem policy de
-- INSERT/UPDATE, qualquer chamada de um usuário logado falha com 42501, apesar do GRANT de
-- tabela para `authenticated`. Medido no banco vivo (2026-12-09, pg_policies): 1 policy, cmd=SELECT.
-- Hoje o vínculo só nasce pela descoberta automática (service_role, que ignora RLS).
--
-- O que muda:
--   1. Policy INSERT e policy UPDATE em product_packaging_compatibility, TO authenticated, só
--      para is_admin_or_above((select auth.uid())) (mesma régua da rota /admin/embalagens e do
--      `isAdmin` do AuthContext). Leitura continua pública (policy existente, intocada).
--      Sem policy de DELETE: desvincular não faz parte deste escopo.
--   2. REVOKE EXECUTE de `anon` em fn_add_packaging_compatibility (anon nunca poderia gravar
--      e a função não deve ser chamável sem sessão) e em fn_product_has_packaging (lê
--      product_packagings, cuja policy é só `authenticated`; para anon sempre devolveria false).
--      `authenticated` e `service_role` seguem com EXECUTE.
--
-- As duas funções continuam SECURITY INVOKER: a autorização é a RLS acima, não a função.
-- Consumidores no front: src/hooks/products/useLinkPackaging.ts e
-- src/hooks/products/useProductPackagingFlags.ts.

DROP POLICY IF EXISTS product_packaging_compatibility_admin_insert
  ON public.product_packaging_compatibility;
CREATE POLICY product_packaging_compatibility_admin_insert
  ON public.product_packaging_compatibility
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

DROP POLICY IF EXISTS product_packaging_compatibility_admin_update
  ON public.product_packaging_compatibility;
CREATE POLICY product_packaging_compatibility_admin_update
  ON public.product_packaging_compatibility
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));

COMMENT ON POLICY product_packaging_compatibility_admin_insert
  ON public.product_packaging_compatibility
  IS 'Vínculo manual caixa-produto: só admin ou acima (fn_add_packaging_compatibility, tela /admin/embalagens).';
COMMENT ON POLICY product_packaging_compatibility_admin_update
  ON public.product_packaging_compatibility
  IS 'Reencaixe do vínculo manual (ON CONFLICT DO UPDATE da fn_add_packaging_compatibility): só admin ou acima.';

REVOKE EXECUTE ON FUNCTION public.fn_add_packaging_compatibility(uuid, uuid, character varying, boolean)
  FROM anon;
REVOKE EXECUTE ON FUNCTION public.fn_product_has_packaging(uuid)
  FROM anon;
