-- Liga fn_assert_public_contract() (smoke test do contrato público Gold<->front) à tela /admin/status.
-- Causa: a função existe desde 20260613181545, mas só tem EXECUTE para service_role (SECURITY DEFINER),
--   então nenhuma tela consegue chamá-la e ninguém vê se custo (cost_price/suggested_price) vazou para
--   v_products_public, se anon ganhou grant de custo, nem a paridade view x produtos x matview de cards.
-- Solução (menor privilégio, mesmo molde de fn_dev_medallion_health, 20261112120300): RPC SECURITY
--   DEFINER de leitura que só devolve o resultado para quem tem papel `dev` (mesma regra do <DevRoute />
--   que protege /admin/status). fn_assert_public_contract() NÃO recebe grant para authenticated.
-- CORREÇÃO DE CAUSA RAIZ (achada ao validar em produção, 2026-12-09, leitura): fn_assert_public_contract()
--   está QUEBRADA desde 20260620160001 (faxina arquivou a view v_products_min_price que o check
--   todo_visivel_tem_preco consultava): falha com 42P01 "relation v_products_min_price does not exist".
--   Esta migration troca só essa subconsulta por v_variant_sale_prices_public (a mesma fonte da view
--   arquivada, 20260611150000 M3); os outros 9 checks ficam idênticos. Medido: 907 produtos ativos sem
--   preço de venda -> WARN; custo não vaza (0/0); anon sem grant de custo; matviews populadas.
-- Rollback: DROP FUNCTION IF EXISTS public.fn_dev_public_contract();
--   (arquivo supabase/rollbacks/20261209190000_rollback.sql; o corpo antigo de fn_assert_public_contract
--   não é restaurado porque só falhava)
--
-- GUARD: fn_assert_public_contract() continua com EXECUTE só para service_role (CREATE OR REPLACE
--   preserva a ACL).

CREATE OR REPLACE FUNCTION public.fn_assert_public_contract()
RETURNS TABLE(check_name text, status text, detail text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'analytics'
AS $$
  WITH base AS (
    SELECT
      (SELECT count(*) FROM products WHERE is_active AND is_deleted IS NOT TRUE)                                   AS prod_visible,
      (SELECT count(*) FROM v_products_public)                                                                     AS vpp,
      (SELECT count(*) FROM mv_product_cards)                                                                      AS cards,
      (SELECT count(*) FROM v_products_public WHERE cost_price IS NOT NULL)                                        AS cost_leak,
      (SELECT count(*) FROM v_products_public WHERE suggested_price IS NOT NULL)                                   AS sugg_leak,
      (SELECT count(*) FROM products p WHERE p.is_active AND p.is_deleted IS NOT TRUE
         AND NOT EXISTS (SELECT 1 FROM v_variant_sale_prices_public m
                          WHERE m.product_id=p.id AND m.sale_price_1 IS NOT NULL))                                 AS no_minprice,
      (SELECT count(*) FROM product_variants pv WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id=pv.product_id)) AS orphan_var,
      (SELECT count(*) FROM product_images pi WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id=pi.product_id))   AS orphan_img,
      (SELECT count(*) FROM pg_matviews WHERE schemaname='analytics' AND NOT ispopulated)                          AS mv_unpop,
      has_column_privilege('anon','public.products','cost_price','SELECT')                                         AS anon_cost,
      has_table_privilege('anon','public.v_products_public','SELECT')                                              AS anon_vpp
  )
  SELECT 'P0_cost_price_nao_vaza',        CASE WHEN cost_leak=0 THEN 'PASS' ELSE 'FAIL' END, 'linhas_com_custo='||cost_leak FROM base
  UNION ALL SELECT 'P0_suggested_nao_vaza', CASE WHEN sugg_leak=0 THEN 'PASS' ELSE 'FAIL' END, 'linhas='||sugg_leak FROM base
  UNION ALL SELECT 'paridade_vpp_vs_ativos', CASE WHEN vpp=prod_visible THEN 'PASS' ELSE 'FAIL' END, vpp||' vs '||prod_visible FROM base
  UNION ALL SELECT 'paridade_cards_vs_vpp',  CASE WHEN cards=vpp THEN 'PASS' ELSE 'WARN' END, cards||' vs '||vpp||' (cards=matview refresh horario, ate ~1h)' FROM base
  UNION ALL SELECT 'todo_visivel_tem_preco',  CASE WHEN no_minprice=0 THEN 'PASS' ELSE 'WARN' END, 'sem_preco='||no_minprice FROM base
  UNION ALL SELECT 'zero_variantes_orfas',    CASE WHEN orphan_var=0 THEN 'PASS' ELSE 'FAIL' END, 'orfas='||orphan_var FROM base
  UNION ALL SELECT 'zero_imagens_orfas',      CASE WHEN orphan_img=0 THEN 'PASS' ELSE 'FAIL' END, 'orfas='||orphan_img FROM base
  UNION ALL SELECT 'matviews_populadas',      CASE WHEN mv_unpop=0 THEN 'PASS' ELSE 'FAIL' END, 'nao_populadas='||mv_unpop FROM base
  UNION ALL SELECT 'anon_SEM_grant_custo',    CASE WHEN anon_cost=false THEN 'PASS' ELSE 'FAIL' END, 'anon_grant_cost='||anon_cost FROM base
  UNION ALL SELECT 'anon_LE_view_publica',    CASE WHEN anon_vpp THEN 'PASS' ELSE 'FAIL' END, 'anon_grant_vpp='||anon_vpp FROM base;
$$;

CREATE OR REPLACE FUNCTION public.fn_dev_public_contract()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  -- WITH ORDINALITY preserva a ordem dos checks definida em fn_assert_public_contract().
  RETURN COALESCE(
    (SELECT jsonb_agg(jsonb_build_object(
              'check_name', c.check_name,
              'status', c.status,
              'detail', c.detail
            ) ORDER BY c.ord)
       FROM public.fn_assert_public_contract() WITH ORDINALITY AS c(check_name, status, detail, ord)),
    '[]'::jsonb
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_public_contract() IS
  'Contrato público Gold<->front para o PublicContractCard (/admin/status, DevRoute): '
  '[{check_name, status PASS|WARN|FAIL, detail}] de fn_assert_public_contract(). Só papel dev '
  '(42501 para os demais). fn_assert_public_contract() segue só com EXECUTE para service_role.';

REVOKE EXECUTE ON FUNCTION public.fn_dev_public_contract() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_public_contract() TO authenticated, service_role;

-- Post-check: ACL esperado.
DO $$
BEGIN
  IF NOT has_function_privilege('authenticated', 'public.fn_dev_public_contract()', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: authenticated sem EXECUTE em fn_dev_public_contract()';
  END IF;
  IF has_function_privilege('anon', 'public.fn_dev_public_contract()', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: anon com EXECUTE em fn_dev_public_contract()';
  END IF;
  IF has_function_privilege('authenticated', 'public.fn_assert_public_contract()', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: authenticated com EXECUTE direto em fn_assert_public_contract()';
  END IF;
  -- Prova que a função deixou de falhar com 42P01 e devolve os 10 checks.
  IF (SELECT count(*) FROM public.fn_assert_public_contract()) <> 10 THEN
    RAISE EXCEPTION 'post-check: fn_assert_public_contract() não devolveu os 10 checks';
  END IF;
END
$$;
