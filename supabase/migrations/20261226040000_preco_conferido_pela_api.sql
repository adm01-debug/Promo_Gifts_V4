-- Migration: 20261226040000_preco_conferido_pela_api
-- Rollback: supabase/rollbacks/20261226040000_rollback.sql
--
-- CAUSA (medida em producao, 16/12/2026; correcao aprovada pelo dono no chat de 16/12):
--   products.price_updated_at so anda quando o VALOR do preco muda (gatilho trg_track_price_updated_products).
--   As telas (pagina do produto, listas, orcamento, painel de custos) leem essa data como "ultima atualizacao do preco
--   pelo fornecedor" e avisam "preco pode estar defasado" depois de 60 dias. Preco que o fornecedor confirma todo dia sem
--   mudar aparecia como defasado: cerca de 5.900 produtos ativos (ex.: XBZ 10800, R$ 1,65 desde junho, conferido hoje).
--
-- O QUE MUDA
--   fn_confirmar_preco_pela_api: a ultima leitura do produto na API do fornecedor (supplier_products_raw.updated_at, do
--   produto ou das suas variacoes, nos ultimos 3 dias) passa a valer como confirmacao do preco: price_updated_at e
--   price_verified_at recebem essa data. No maximo uma vez a cada 20 h por produto, 1.500 por rodada.
--   Rotina preco-conferido-api, de hora em hora. O historico de quando o preco mudou segue em price_history.

CREATE OR REPLACE FUNCTION public.fn_confirmar_preco_pela_api(p_limite integer DEFAULT 1500)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_n integer;
BEGIN
  -- Origem automatica: nao trava campo (fn_products_capture_manual_edits) e o modo lote poupa os gatilhos pesados.
  PERFORM set_config('app.write_source', 'derivado', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  WITH l AS (
    SELECT r.product_id AS pid, max(r.updated_at) AS u
      FROM public.supplier_products_raw r
     WHERE r.product_id IS NOT NULL AND r.updated_at > now() - interval '3 days'
     GROUP BY 1
    UNION ALL
    SELECT v.product_id, max(r.updated_at)
      FROM public.supplier_products_raw r
      JOIN public.product_variants v ON v.supplier_sku = r.supplier_sku
      JOIN public.products p ON p.id = v.product_id AND p.supplier_id = r.supplier_id
     WHERE r.updated_at > now() - interval '3 days'
     GROUP BY 1
  ), u AS (
    SELECT pid, least(max(u), now()) AS u FROM l GROUP BY 1
  ), alvo AS (
    SELECT p.id, u.u
      FROM public.products p
      JOIN u ON u.pid = p.id
     WHERE p.is_active AND p.is_deleted IS NOT TRUE
       AND (p.price_updated_at IS NULL OR u.u > p.price_updated_at + interval '20 hours')
     ORDER BY p.price_updated_at NULLS FIRST
     LIMIT greatest(p_limite, 0)
  )
  UPDATE public.products p
     SET price_updated_at  = a.u,
         price_verified_at = greatest(COALESCE(p.price_verified_at, a.u), a.u)
    FROM alvo a
   WHERE p.id = a.id;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN jsonb_build_object('confirmados', v_n, 'ts', now());
END;
$fn$;

COMMENT ON FUNCTION public.fn_confirmar_preco_pela_api(integer) IS
  'Marca como conferido o preco do produto que a API do fornecedor entregou nos ultimos 3 dias. Chamador: cron preco-conferido-api.';
REVOKE ALL ON FUNCTION public.fn_confirmar_preco_pela_api(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_confirmar_preco_pela_api(integer) TO service_role;

DO $cron$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'preco-conferido-api') THEN
    PERFORM cron.unschedule('preco-conferido-api');
  END IF;
  PERFORM cron.schedule(
    'preco-conferido-api',
    '47 * * * *',
    $cmd$SELECT public.fn_cron_safe_run(9261226::bigint, 'SELECT public.fn_confirmar_preco_pela_api(1500);', 120000, 'preco-conferido');$cmd$
  );
END
$cron$;
