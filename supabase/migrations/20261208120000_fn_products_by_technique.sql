-- Migration: 20261208120000_fn_products_by_technique
-- Filtro "Técnicas" do catálogo: IDs de produtos que aceitam as técnicas escolhidas.
--
-- Rollback: supabase/rollbacks/20261208120000_rollback.sql
-- (DROP FUNCTION public.fn_products_by_technique(text[]); nenhum dado é tocado.)
--
-- Versão original 20261205170000 (mergeada na #4467, nunca aplicada): o preflight E066 recusou
-- por falta de pg_temp no search_path; como migration pendente não pode ser alterada (E75),
-- vira esta versão nova com a correção (mesmo precedente da 20261112011000).
--
-- Causa: a seção "Técnicas" do painel de filtros estava oculta
-- (SF-TECNICAS-DEAD-FILTER, src/components/filters/FilterPanel.tsx) porque o
-- front filtrava por `product.metadata.techniques`, que nenhum mapper preenche.
-- Selecionar "Sublimação" não filtrava nada. Esta função resolve no servidor,
-- no mesmo padrão de cor/material/metadados (Set de product IDs).
--
-- Caminho dos dados (só linhas ativas):
--   print_area_techniques (product_id, is_active, tabela_preco_id)
--     → tabela_preco_gravacao_oficial (id, ativo, grupo_tecnica)
--     → tecnicas_gravacao.codigo (SERIGRAFIA, LASER, SUBLIMACAO, UV_DIGITAL…)
--   produto ativo e não apagado (is_active, deleted_at IS NULL, is_deleted).
--
-- Formato de `p_tecnicas` (cada item, sem diferenciar maiúsculas):
--   * id de `personalization_techniques` — é o que o painel guarda em
--     `filters.techniques` (TechniquesFilter, SimpleFilters.tsx: `tech.id`);
--   * `personalization_techniques.code` (ex.: 'sublimacao', 'silk');
--   * `tecnicas_gravacao.codigo` (ex.: 'SUBLIMACAO', 'SERIGRAFIA').
--   Os dois primeiros viram código de `tecnicas_gravacao` pela ponte
--   `personalization_technique_mappings` (11 linhas). Itens desconhecidos são
--   ignorados; lista vazia/nula devolve zero linhas.
--
-- Por que SECURITY DEFINER (e não INVOKER): `personalization_technique_mappings`
-- tem RLS `admin_only` para `authenticated`. Medido na cópia local
-- (backup 2026-12-02) com papel `authenticated` sem admin: 0 de 11 linhas
-- visíveis. Como INVOKER, o vendedor receberia zero produtos e a grade zeraria.
-- A função só devolve IDs de produtos ativos e não apagados — o mesmo que a
-- policy `products_authenticated_read` já entrega a qualquer usuário logado.
-- Mesmo padrão de `fn_super_filtro_product_ids` (STABLE, SECURITY DEFINER,
-- search_path=public,pg_temp, EXECUTE para authenticated e service_role).
--
-- Autorização: EXECUTE só para `authenticated` e `service_role` (anon e PUBLIC
-- revogados, como `fn_super_filtro_product_ids` e a correção 20261205013000) e,
-- dentro da função, exige sessão (`auth.uid()`) ou `service_role`.
--
-- Consumidor no front: src/hooks/products/useProductsByTechnique.ts.

CREATE OR REPLACE FUNCTION public.fn_products_by_technique(p_tecnicas text[])
RETURNS TABLE (product_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
  WITH entrada AS (
    SELECT DISTINCT lower(btrim(x)) AS v
      FROM unnest(COALESCE(p_tecnicas, '{}'::text[])) AS x
     WHERE NULLIF(btrim(x), '') IS NOT NULL
  ),
  codigos AS (
    -- id ou code de personalization_techniques → código pela ponte
    SELECT m.tecnica_gravacao_codigo::text AS codigo
      FROM personalization_technique_mappings m
      JOIN personalization_techniques pt ON pt.id = m.personalization_tech_id
     WHERE pt.id::text IN (SELECT v FROM entrada)
        OR lower(pt.code) IN (SELECT v FROM entrada)
    UNION
    -- código direto de tecnicas_gravacao
    SELECT tg.codigo::text
      FROM tecnicas_gravacao tg
     WHERE lower(tg.codigo) IN (SELECT v FROM entrada)
  )
  SELECT DISTINCT pat.product_id
    FROM print_area_techniques pat
    JOIN tabela_preco_gravacao_oficial t
      ON t.id = pat.tabela_preco_id
     AND t.ativo = true
    JOIN products p
      ON p.id = pat.product_id
     AND p.is_active = true
     AND p.deleted_at IS NULL
     AND p.is_deleted IS NOT TRUE
   WHERE pat.is_active = true
     AND t.grupo_tecnica::text IN (SELECT codigo FROM codigos)
     AND ((SELECT auth.uid()) IS NOT NULL OR (SELECT auth.role()) = 'service_role');
$$;

COMMENT ON FUNCTION public.fn_products_by_technique(text[]) IS
  'Filtro Técnicas do catálogo: IDs de produtos ativos com área de gravação ativa '
  'nas técnicas pedidas (id/code de personalization_techniques ou codigo de '
  'tecnicas_gravacao). SECURITY DEFINER porque a ponte '
  'personalization_technique_mappings é admin_only na RLS; EXECUTE só para '
  'authenticated e service_role.';

REVOKE ALL ON FUNCTION public.fn_products_by_technique(text[]) FROM PUBLIC;

DO $$
BEGIN
  -- Roles do Supabase podem não existir num banco efêmero (teste local, CI).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_products_by_technique(text[]) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT EXECUTE ON FUNCTION public.fn_products_by_technique(text[]) TO authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.fn_products_by_technique(text[]) TO service_role;
  END IF;
END
$$;
