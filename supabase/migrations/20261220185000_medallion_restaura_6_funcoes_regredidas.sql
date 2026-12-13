-- Medallion: restaura 6 funções que voltaram a corpos ANTIGOS em produção.
--
-- CAUSA (lida na produção em 13/12/2026, transação READ ONLY): o corpo vivo destas funções é o de um
-- arquivo de migration anterior ao da cadeia; os arquivos novos constam no ledger (created_by copilot*,
-- sem statements), mas o efeito não está no banco. Evidência por função em
-- ~/projetos/_tmp/claude/medallion/drift1312/RELATORIO.md (md5 de prosrc e de pg_get_functiondef).
--
-- O QUE FAZ: para cada função, aceita só dois estados — o antigo medido em produção ou o da cadeia
-- (idempotente) — e grava o corpo da cadeia exatamente como pg_get_functiondef o devolve numa cópia com a
-- cadeia completa (baseline + migrations até 20261223140100). CREATE OR REPLACE preserva dono e ACL.
-- Nenhuma tabela, coluna, cron ou GRANT muda. Nenhum dado é tocado.
--
--   fn_xbz_stock_fast_sync_v3: estoque XBZ volta a passar pela Prata e a carimbar stock_synced_at (Bloco 0.2, 20261220100000); timeout 300s
--   fn_promote_padronizacao: promoção volta a respeitar a decisão da Prata (categoria, técnica, material) e o backlink (20261221090000)
--   fn_import_stock_from_spot: estoque SPOT volta ao fluxo Bronze -> Prata -> Ouro (Bloco 0.1, 20261220130000)
--   fn_spot_direct_prices_gold: sai o corpo com o CTE parsed repetido (erro ao executar); volta o de 20261207023000
--   fn_asia_recover_stale_queue: fila de imagens da Asia volta a pôr em quarentena o que estourou tentativas (20261209100000)
--   fn_asia_run_image_cycle: ciclo de imagens da Asia sem lock de sessão e sem pg_sleep segurando conexão (20261209100000)
--
-- Fora do escopo: fn_resolve_supplier_arrivals (PR #5336, sessão BSG); fn_capture_supplier_promise e
-- fn_expire_pending_promises (diferença só de forma, conferida pela sessão BSG).

DO $guarda$
DECLARE
  v_md5 text;
BEGIN
  PERFORM pg_advisory_xact_lock(9260101);
  v_md5 := md5(pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure));
  IF v_md5 NOT IN ('b684b2cd3dcf47da7956c703c0945c53', '17cbe13b24aa71fdabb8d000739e9842') THEN
    RAISE EXCEPTION 'deriva: fn_xbz_stock_fast_sync_v3 vivo tem md5 % (esperado b684b2cd3dcf47da7956c703c0945c53 antigo ou 17cbe13b24aa71fdabb8d000739e9842 cadeia)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure));
  -- 2026-12-13: a 20261220190001 (MEDALLION 1.3) ja instalou o corpo superconjunto
  -- (F2.2 + backlink padronizacao_id + sync_status='synced'); md5 9c4f0c22. Nao regride.
  IF v_md5 NOT IN ('71c1a961b681a1b00a5b34fd0e46ed58', 'b385d5edfbc04775a0b68363d5f4ea25', '9c4f0c22d1680ae82377bd508a08a9cd') THEN
    RAISE EXCEPTION 'deriva: fn_promote_padronizacao vivo tem md5 % (esperado 71c1a961 antigo, b385d5ed cadeia ou 9c4f0c22 medallion 1.3)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_import_stock_from_spot(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('114453eab7466c2712bf0bf1c77baf3b', 'a6ff14b670f111763d51a8398034ab17') THEN
    RAISE EXCEPTION 'deriva: fn_import_stock_from_spot vivo tem md5 % (esperado 114453eab7466c2712bf0bf1c77baf3b antigo ou a6ff14b670f111763d51a8398034ab17 cadeia)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_spot_direct_prices_gold(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('f00dd4b7e92ce8c29be72a090b18bbc5', 'fa1b48930e634dfcaab73b253c017677') THEN
    RAISE EXCEPTION 'deriva: fn_spot_direct_prices_gold vivo tem md5 % (esperado f00dd4b7e92ce8c29be72a090b18bbc5 antigo ou fa1b48930e634dfcaab73b253c017677 cadeia)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_recover_stale_queue()'::regprocedure));
  IF v_md5 NOT IN ('2c35e6778a8c94ba58d0fdd8d40b5090', '1b698c07cc20682300ac149d0d83eee1') THEN
    RAISE EXCEPTION 'deriva: fn_asia_recover_stale_queue vivo tem md5 % (esperado 2c35e6778a8c94ba58d0fdd8d40b5090 antigo ou 1b698c07cc20682300ac149d0d83eee1 cadeia)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_run_image_cycle(integer,integer)'::regprocedure));
  IF v_md5 NOT IN ('5ad8ada3a0a48653e12378703d0dca94', '0787d6b2730054d1fbae78b08b12ac12') THEN
    RAISE EXCEPTION 'deriva: fn_asia_run_image_cycle vivo tem md5 % (esperado 5ad8ada3a0a48653e12378703d0dca94 antigo ou 0787d6b2730054d1fbae78b08b12ac12 cadeia)', v_md5;
  END IF;
END
$guarda$;

-- fn_xbz_stock_fast_sync_v3
CREATE OR REPLACE FUNCTION public.fn_xbz_stock_fast_sync_v3(p_supplier_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
 SET statement_timeout TO '300s'
AS $function$
DECLARE
  v_silver_updated   int := 0;
  v_vss_updated      int := 0;
  v_variants_updated int := 0;
  v_bronze_closed    int := 0;
  v_swatches         int := 0;
  v_changed_products uuid[] := '{}';
  v_prev_bulk        text := current_setting('app.bulk_import_mode', true);
  v_prev_src         text := current_setting('app.write_source', true);
  v_t0               timestamptz := clock_timestamp();
BEGIN
  -- Uma execução por vez (o cron já tem a trava dele; esta cobre chamada manual em paralelo).
  IF NOT pg_try_advisory_xact_lock(hashtextextended('fn_xbz_stock_fast_sync_v3', 0)) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado', 'ts', now());
  END IF;

  -- Escrita do pipeline: não cria trava falsa em products.locked_fields (fn_products_capture_manual_edits)
  -- e liga o modo em lote (os gatilhos por linha de swatches pulam; o rebuild é feito no passo 4).
  PERFORM set_config('app.write_source', 'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- PASSO 1: Bronze (stock_data.Quantity) -> Prata (produtos_padronizacao_variantes).
  -- Quantity ausente, JSON null, vazio ou não numérico: a linha fica de fora (nunca zera estoque).
  WITH src AS (
    SELECT spr.supplier_reference::text AS ref,
           LEAST(GREATEST(round(q.qty), 0), 2000000000)::int AS qty,
           CASE WHEN p.preco > 0 AND p.preco <= 999999.9999 THEN p.preco END AS preco
      FROM public.supplier_products_raw spr
      CROSS JOIN LATERAL (
        SELECT CASE
                 WHEN jsonb_typeof(spr.stock_data->'Quantity') = 'number' THEN (spr.stock_data->>'Quantity')::numeric
                 WHEN spr.stock_data->>'Quantity' ~ '^\s*[0-9]+\s*$'      THEN btrim(spr.stock_data->>'Quantity')::numeric
               END AS qty
      ) q
      CROSS JOIN LATERAL (
        SELECT CASE
                 WHEN jsonb_typeof(spr.raw_data->'PrecoVenda') = 'number' THEN (spr.raw_data->>'PrecoVenda')::numeric
                 WHEN spr.raw_data->>'PrecoVenda' ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' THEN btrim(spr.raw_data->>'PrecoVenda')::numeric
               END AS preco
      ) p
     WHERE spr.supplier_id = p_supplier_id
       AND q.qty IS NOT NULL
  )
  UPDATE public.produtos_padronizacao_variantes ppv
     SET stock_quantity  = src.qty,
         cost_price      = COALESCE(src.preco, ppv.cost_price),
         stock_synced_at = now()
    FROM src
   WHERE ppv.supplier_id       = p_supplier_id
     AND ppv.variant_reference = src.ref
     AND (ppv.stock_quantity IS DISTINCT FROM src.qty
          OR ppv.stock_synced_at IS NULL
          OR (src.preco IS NOT NULL AND ppv.cost_price IS DISTINCT FROM src.preco));
  GET DIAGNOSTICS v_silver_updated = ROW_COUNT;

  -- PASSO 2: Prata -> Ouro variant_supplier_sources (só variante ativa; custo nunca apagado por feed sem preço).
  WITH silver AS (
    SELECT DISTINCT ON (ppv.variant_id)
           ppv.variant_id,
           GREATEST(ppv.stock_quantity, 0) AS qty,
           CASE WHEN ppv.cost_price > 0 AND ppv.cost_price <= 999999.9999 THEN round(ppv.cost_price, 4) END AS cost
      FROM public.produtos_padronizacao_variantes ppv
     WHERE ppv.supplier_id = p_supplier_id
       AND ppv.variant_id IS NOT NULL
       AND ppv.stock_quantity IS NOT NULL
     ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id
  )
  UPDATE public.variant_supplier_sources vss
     SET quantity             = s.qty,
         stock_main_warehouse = s.qty,
         cost_price           = COALESCE(NULLIF(s.cost, 0), vss.cost_price),
         stock_synced_at      = now(),
         last_synced_at       = now()
    FROM silver s
    JOIN public.product_variants pv ON pv.id = s.variant_id AND pv.is_active = true
   WHERE vss.variant_id  = s.variant_id
     AND vss.supplier_id = p_supplier_id
     AND (vss.quantity IS DISTINCT FROM s.qty
          OR vss.stock_main_warehouse IS DISTINCT FROM s.qty
          OR vss.stock_synced_at IS NULL
          OR COALESCE(NULLIF(s.cost, 0), vss.cost_price) IS DISTINCT FROM vss.cost_price);
  GET DIAGNOSTICS v_vss_updated = ROW_COUNT;

  -- PASSO 3: Prata -> Ouro product_variants (só variante ativa) e guarda os produtos que mudaram.
  WITH silver AS (
    SELECT DISTINCT ON (ppv.variant_id)
           ppv.variant_id,
           GREATEST(ppv.stock_quantity, 0) AS qty
      FROM public.produtos_padronizacao_variantes ppv
     WHERE ppv.supplier_id = p_supplier_id
       AND ppv.variant_id IS NOT NULL
       AND ppv.stock_quantity IS NOT NULL
     ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id
  ),
  upd AS (
    UPDATE public.product_variants pv
       SET stock_quantity        = s.qty,
           last_sync_at          = now(),
           last_sync_supplier_id = p_supplier_id
      FROM silver s
     WHERE pv.id = s.variant_id
       AND pv.is_active = true
       AND pv.stock_quantity IS DISTINCT FROM s.qty
    RETURNING pv.product_id
  )
  SELECT count(*), COALESCE(array_agg(DISTINCT product_id), '{}'::uuid[])
    INTO v_variants_updated, v_changed_products
    FROM upd;

  -- PASSO 4a: fecha o estoque pendente no Bronze das linhas que já têm Prata e Quantity válida e carimba
  -- stock_synced_at/stock_processed_at (como fn_import_stock_xbz). Só linhas pendentes são carimbadas.
  UPDATE public.supplier_products_raw spr
     SET stock_status       = 'processed'::public.supplier_raw_status,
         stock_synced_at    = now(),
         stock_processed_at = now()
   WHERE spr.supplier_id  = p_supplier_id
     AND spr.stock_status IN ('pending'::public.supplier_raw_status, 'processing'::public.supplier_raw_status, 'failed'::public.supplier_raw_status)
     AND (jsonb_typeof(spr.stock_data->'Quantity') = 'number' OR spr.stock_data->>'Quantity' ~ '^\s*[0-9]+\s*$')
     AND EXISTS (SELECT 1
                   FROM public.produtos_padronizacao_variantes ppv
                  WHERE ppv.supplier_id       = spr.supplier_id
                    AND ppv.variant_reference = spr.supplier_reference);
  GET DIAGNOSTICS v_bronze_closed = ROW_COUNT;

  -- PASSO 4b: bulk_import_mode desliga o gatilho por linha de swatches; refaz só os produtos alterados.
  -- fn_rebuild_color_swatches retorna jsonb (PERFORM seria no-op silencioso).
  IF cardinality(v_changed_products) > 0 THEN
    UPDATE public.products p
       SET color_swatches = s.sw
      FROM (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw
              FROM unnest(v_changed_products) AS x(id)) s
     WHERE p.id = s.id
       AND p.color_swatches IS DISTINCT FROM s.sw;
    GET DIAGNOSTICS v_swatches = ROW_COUNT;
  END IF;

  -- devolve o contexto da transação como estava
  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);

  RETURN jsonb_build_object(
    'success',          true,
    'silver_updated',   v_silver_updated,
    'vss_updated',      v_vss_updated,
    'variants_updated', v_variants_updated,
    'bronze_closed',    v_bronze_closed,
    'swatches_rebuilt', v_swatches,
    'segundos',         round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 2),
    'ts',               now()
  );
END;
$function$;

-- fn_promote_padronizacao
-- 2026-12-13: corpo NAO recriado aqui de proposito. O corpo que esta migration trazia
-- (md5 b385d5ed) e anterior ao MEDALLION 1.3 (20261220190001), que instalou o superconjunto
-- com sync_status='synced'. Recriar com o corpo antigo seria regressao. O guard acima
-- aceita o corpo 1.3 e o pos-check confirma que o corpo vivo e um dos dois.

-- fn_import_stock_from_spot
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
 RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_ing  jsonb;
  v_sync jsonb;
BEGIN
  v_ing  := public.fn_spot_ingest_stocks_to_bronze(p_stocks);
  v_sync := public.fn_spot_stock_fast_sync();

  RETURN QUERY SELECT
    (v_ing ->> 'items_received')::int,
    (v_ing ->> 'bronze_updated')::int,
    0,
    (v_ing ->> 'skus_not_in_bronze')::int,
    0,
    jsonb_build_object('ingest', v_ing, 'sync', v_sync, 'fluxo', 'bronze_prata_ouro');
END;
$function$;

-- fn_spot_direct_prices_gold
CREATE OR REPLACE FUNCTION public.fn_spot_direct_prices_gold(p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sid     CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'; -- STRICKER
  v_total   int;
  v_updated int := 0;
  v_skipped int := 0;
  v_errors  int := 0;
  v_errs    jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_direct_prices_gold: p_items deve ser array jsonb';
  END IF;

  CREATE TEMP TABLE _spot_items ON COMMIT DROP AS
  WITH itens AS (
    SELECT ord,
           NULLIF(TRIM(COALESCE(
             e->>'Sku', e->>'WebSku',
             e->>'sku', e->>'webSku')), '') AS sku,
           e AS raw
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(e, ord)
  ),
  validos AS (
    SELECT ord, sku, raw FROM itens WHERE sku IS NOT NULL
  ),
  com_variante AS (
    SELECT v.ord,
           v.sku,
           v.raw,
           (SELECT vss.variant_id
              FROM public.variant_supplier_sources vss
             WHERE vss.supplier_sku = v.sku
               AND vss.supplier_id  = v_sid
             LIMIT 1) AS variant_id
      FROM validos v
  )
  SELECT ord, sku, raw, variant_id FROM com_variante;

  CREATE INDEX ON _spot_items (variant_id);

  v_total := (SELECT count(*) FROM _spot_items);

  -- Itens sem SKU ou sem variante correspondente: same bucket de skipped do loop.
  SELECT count(*) INTO v_skipped
    FROM _spot_items
   WHERE sku IS NULL OR variant_id IS NULL;

  -- Um unico UPDATE para todos os itens.
  --
  -- O loop original fazia o match por supplier_sku (nao por variante) e, para
  -- SKUs repetidos no payload, aplicava cada ocorrencia em sequencia com
  -- COALESCE(novo, atual). O efeito composto e: o valor da ULTIMA ocorrencia
  -- que traz aquele campo, ou o valor anterior se nenhuma posterior trouxer.
  -- As agregacoes abaixo reproduzem isso em ordem cronologica (ord ASC):
  --   1. array da coluna, descartando nulos, ordenado por ord
  --   2. ultimo elemento do array = valor que o loop terminaria gravando
  -- Array vazio vira NULL e o COALESCE do SET preserva o valor atual,
  -- exatamente como COALESCE(novo, atual) no loop.
  UPDATE public.variant_supplier_sources vss
     SET cost_price       = s.p1,
         cost_price_1     = COALESCE(s.p1, vss.cost_price_1),
         min_qty_1        = COALESCE(s.q1, vss.min_qty_1),
         cost_price_2     = COALESCE(s.p2, vss.cost_price_2),
         min_qty_2        = COALESCE(s.q2, vss.min_qty_2),
         cost_price_3     = COALESCE(s.p3, vss.cost_price_3),
         min_qty_3        = COALESCE(s.q3, vss.min_qty_3),
         cost_price_4     = COALESCE(s.p4, vss.cost_price_4),
         min_qty_4        = COALESCE(s.q4, vss.min_qty_4),
         cost_price_5     = COALESCE(s.p5, vss.cost_price_5),
         min_qty_5        = COALESCE(s.q5, vss.min_qty_5),
         your_price       = COALESCE(s.your_price, vss.your_price),
         source           = 'hot_path_prices',
         price_updated_at = now(),
         -- last_synced_at NAO e tocado: pertence ao ultimo sync de STOCK real.
         updated_at       = now()
    FROM (
      WITH ordenado AS (
        SELECT sku, ord, raw
          FROM _spot_items
         WHERE variant_id IS NOT NULL
           AND NULLIF(raw->>'Price1', '') IS NOT NULL
      ),
      por_sku AS (
        SELECT sku,
               (array_agg(NULLIF(raw->>'Price1', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price1', '') IS NOT NULL)) AS a_price1,
               (array_agg(NULLIF(raw->>'MinQt1', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt1', '') IS NOT NULL)) AS a_minqt1,
               (array_agg(NULLIF(raw->>'Price2', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price2', '') IS NOT NULL)) AS a_price2,
               (array_agg(NULLIF(raw->>'MinQt2', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt2', '') IS NOT NULL)) AS a_minqt2,
               (array_agg(NULLIF(raw->>'Price3', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price3', '') IS NOT NULL)) AS a_price3,
               (array_agg(NULLIF(raw->>'MinQt3', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt3', '') IS NOT NULL)) AS a_minqt3,
               (array_agg(NULLIF(raw->>'Price4', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price4', '') IS NOT NULL)) AS a_price4,
               (array_agg(NULLIF(raw->>'MinQt4', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt4', '') IS NOT NULL)) AS a_minqt4,
               (array_agg(NULLIF(raw->>'Price5', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'Price5', '') IS NOT NULL)) AS a_price5,
               (array_agg(NULLIF(raw->>'MinQt5', '')::int ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'MinQt5', '') IS NOT NULL)) AS a_minqt5,
               (array_agg(NULLIF(raw->>'YourPrice', '')::numeric ORDER BY ord)
                  FILTER (WHERE NULLIF(raw->>'YourPrice', '') IS NOT NULL)) AS a_yourprice
          FROM ordenado
         GROUP BY sku
      )
      SELECT sku,
             a_price1[array_length(a_price1, 1)] AS p1,
             a_price2[array_length(a_price2, 1)] AS p2,
             a_price3[array_length(a_price3, 1)] AS p3,
             a_price4[array_length(a_price4, 1)] AS p4,
             a_price5[array_length(a_price5, 1)] AS p5,
             a_minqt1[array_length(a_minqt1, 1)] AS q1,
             a_minqt2[array_length(a_minqt2, 1)] AS q2,
             a_minqt3[array_length(a_minqt3, 1)] AS q3,
             a_minqt4[array_length(a_minqt4, 1)] AS q4,
             a_minqt5[array_length(a_minqt5, 1)] AS q5,
             a_yourprice[array_length(a_yourprice, 1)] AS your_price
        FROM por_sku
    ) s
   WHERE vss.supplier_sku = s.sku
     AND vss.supplier_id  = v_sid;
  /*
   * Contadores com a mesma semantica do loop original:
   *   updated = ocorrencias do payload que alteraram uma linha. SKU repetido
   *             conta uma vez por ocorrencia, por isso somamos sobre as
   *             ocorrencias e nao sobre os SKUs distintos.
   *   skipped = itens sem SKU + SKUs inexistentes para o fornecedor + itens
   *             sem Price1 (= total de itens menos as ocorrencias uteis).
   *   errors  = itens cujo CAST/UPDATE falhou. No loop cada item era isolado
   *             em BEGIN/EXCEPTION; aqui a operacao e unica, entao um dado
   *             invalido aborta a chamada em vez de ser contado. Documentado
   *             como divergencia consciente no corpo da PR.
   */
  v_updated := COALESCE((
    SELECT sum(array_length(x.oc, 1))
      FROM (
        SELECT array_agg(i.ord) AS oc
          FROM _spot_items i
         WHERE i.variant_id IS NOT NULL
           AND NULLIF(i.raw->>'Price1', '') IS NOT NULL
         GROUP BY i.sku
      ) x
  ), 0);

  v_skipped := v_total - v_updated;
  v_errors  := 0;

  RETURN jsonb_build_object(
    'feed',          'hot_path_prices',
    'supplier',      'STRICKER',
    'updated',       v_updated,
    'skipped',       v_skipped,
    'errors',        v_errors,
    'error_samples', v_errs,
    'updated_at',    now()
  );
END;
$function$;

-- fn_asia_recover_stale_queue
CREATE OR REPLACE FUNCTION public.fn_asia_recover_stale_queue()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c_max_attempts CONSTANT integer := 5;
  v_quarantined integer; v_err_quar integer; v_recovered integer; v_retried integer; v_mapping_stale integer;
BEGIN
  -- Parado em uploading, já na tentativa limite -> quarentena, com o motivo.
  UPDATE public.asia_image_import_queue q
     SET status = 'quarantine',
         last_error = left(format('quarentena: %s tentativas sem resposta do uploader (limite %s); ultimo envio %s; pg_net: %s',
                      q.attempts, c_max_attempts, q.updated_at,
                      COALESCE((SELECT left(COALESCE(r.error_msg, 'http ' || r.status_code::text), 120)
                                  FROM public.asia_upload_mapping m
                                  JOIN net._http_response r ON r.id = m.request_id
                                 WHERE m.queue_id = q.id
                                 ORDER BY m.created_at DESC LIMIT 1), 'sem resposta registrada')), 500),
         updated_at = now()
   WHERE q.status = 'uploading' AND q.updated_at < now() - INTERVAL '5 minutes'
     AND q.attempts >= c_max_attempts;
  GET DIAGNOSTICS v_quarantined = ROW_COUNT;

  -- Parado em uploading, ainda com tentativas -> volta para pending, registrando por quê.
  UPDATE public.asia_image_import_queue
     SET status = 'pending',
         last_error = left(format('sem resposta do uploader em 5 min (tentativa %s de %s)', attempts, c_max_attempts), 500),
         updated_at = now()
   WHERE status = 'uploading' AND updated_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_recovered = ROW_COUNT;

  -- Erro com tentativas sobrando -> nova tentativa; sem sobrar -> quarentena (o erro já está gravado).
  UPDATE public.asia_image_import_queue
     SET status = 'pending', updated_at = now()
   WHERE status = 'error' AND attempts < c_max_attempts;
  GET DIAGNOSTICS v_retried = ROW_COUNT;

  UPDATE public.asia_image_import_queue
     SET status = 'quarantine', last_error = left('quarentena: ' || COALESCE(last_error, 'erro sem mensagem'), 500), updated_at = now()
   WHERE status = 'error' AND attempts >= c_max_attempts;
  GET DIAGNOSTICS v_err_quar = ROW_COUNT;
  v_quarantined := v_quarantined + v_err_quar;

  UPDATE public.asia_upload_mapping SET status = 'stale'
   WHERE status = 'pending' AND created_at < now() - INTERVAL '5 minutes';
  GET DIAGNOSTICS v_mapping_stale = ROW_COUNT;

  RETURN jsonb_build_object('queue_recovered', v_recovered, 'errors_retried', v_retried,
                            'quarantined', v_quarantined, 'mapping_stale', v_mapping_stale);
END;
$function$;

-- fn_asia_run_image_cycle
CREATE OR REPLACE FUNCTION public.fn_asia_run_image_cycle(p_limit integer DEFAULT 20, p_wait_seconds integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
-- p_wait_seconds é mantido só por compatibilidade: o pg_net envia depois do COMMIT, então esperar aqui
-- não adianta. A resposta deste despacho é colhida no INÍCIO do próximo ciclo.
DECLARE
  v_harvest jsonb; v_stale jsonb; v_dispatch jsonb;
BEGIN
  IF NOT pg_try_advisory_xact_lock(74108913) THEN
    RETURN jsonb_build_object('status', 'skipped_already_running',
      'pending_queue', (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending'));
  END IF;

  v_harvest := public.fn_asia_harvest_queue_batch();
  v_stale   := public.fn_asia_recover_stale_queue();

  IF (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending') = 0 THEN
    RETURN jsonb_build_object('status', 'no_pending', 'harvest', v_harvest, 'stale', v_stale);
  END IF;

  v_dispatch := public.fn_asia_dispatch_queue_batch(p_limit);

  RETURN jsonb_build_object('status', 'ok', 'dispatched', v_dispatch->>'dispatched',
    'harvest', v_harvest, 'stale', v_stale,
    'pending_queue', (SELECT COUNT(*) FROM public.asia_image_import_queue WHERE status = 'pending'));
END;
$function$;

DO $pos$
DECLARE
  v_md5 text;
BEGIN
  v_md5 := md5(pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure));
  IF v_md5 <> '17cbe13b24aa71fdabb8d000739e9842' THEN
    RAISE EXCEPTION 'pos-check: fn_xbz_stock_fast_sync_v3 ficou com md5 % (esperado 17cbe13b24aa71fdabb8d000739e9842)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_promote_padronizacao(uuid)'::regprocedure));
  IF v_md5 NOT IN ('b385d5edfbc04775a0b68363d5f4ea25', '9c4f0c22d1680ae82377bd508a08a9cd') THEN
    RAISE EXCEPTION 'pos-check: fn_promote_padronizacao ficou com md5 % (esperado b385d5ed ou 9c4f0c22 da 1.3)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_import_stock_from_spot(jsonb)'::regprocedure));
  IF v_md5 <> 'a6ff14b670f111763d51a8398034ab17' THEN
    RAISE EXCEPTION 'pos-check: fn_import_stock_from_spot ficou com md5 % (esperado a6ff14b670f111763d51a8398034ab17)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_spot_direct_prices_gold(jsonb)'::regprocedure));
  IF v_md5 <> 'fa1b48930e634dfcaab73b253c017677' THEN
    RAISE EXCEPTION 'pos-check: fn_spot_direct_prices_gold ficou com md5 % (esperado fa1b48930e634dfcaab73b253c017677)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_recover_stale_queue()'::regprocedure));
  IF v_md5 <> '1b698c07cc20682300ac149d0d83eee1' THEN
    RAISE EXCEPTION 'pos-check: fn_asia_recover_stale_queue ficou com md5 % (esperado 1b698c07cc20682300ac149d0d83eee1)', v_md5;
  END IF;
  v_md5 := md5(pg_get_functiondef('public.fn_asia_run_image_cycle(integer,integer)'::regprocedure));
  IF v_md5 <> '0787d6b2730054d1fbae78b08b12ac12' THEN
    RAISE EXCEPTION 'pos-check: fn_asia_run_image_cycle ficou com md5 % (esperado 0787d6b2730054d1fbae78b08b12ac12)', v_md5;
  END IF;
  RAISE NOTICE 'medallion restaura 6: corpos da cadeia gravados';
END
$pos$;
