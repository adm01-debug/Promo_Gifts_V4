CREATE OR REPLACE FUNCTION public.fn_asia_stock_fast_sync(p_skus jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
  v_asia       CONSTANT uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_t0         timestamptz := clock_timestamp();
  v_prev_bulk  text := current_setting('app.bulk_import_mode', true);
  v_prev_src   text := current_setting('app.write_source', true);
  v_seen       int := 0;
  v_descartados  int := 0;
  v_validos    int := 0;
  v_aplicados  int := 0;
  v_por_sku    int := 0;
  v_sem_org    int := 0;
  v_bronze     int := 0;
  v_prata      int := 0;
  v_vss_novos  int := 0;
  v_vss        int := 0;
  v_pv         int := 0;
  v_fechados   int := 0;
  v_prod       int := 0;
  v_swatches   int := 0;
  v_pids       uuid[] := '{}';
  v_pids2      uuid[] := '{}';
BEGIN
  IF p_skus IS NULL OR jsonb_typeof(p_skus) <> 'array' THEN
    RAISE EXCEPTION 'fn_asia_stock_fast_sync: p_skus deve ser um array jsonb de {sku, qtd_estoque, qtd_estoque_em_sp, preco}'
      USING ERRCODE = '22023';
  END IF;

  IF NOT pg_try_advisory_xact_lock(hashtext('fn_asia_stock_fast_sync')::bigint) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'lock_ocupado');
  END IF;

  v_seen := jsonb_array_length(p_skus);

  -- Origem de escrita automatica (nao cria trava falsa em products.locked_fields) e modo lote
  -- (fn_trigger_rebuild_swatches_on_variant sai sem fazer nada; o rebuild e explicito no PASSO 4).
  PERFORM set_config('app.write_source', 'pipeline_stock', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- PASSO 0: payload -> tabela de trabalho (1 linha por SKU; SKU repetido vale a ultima ocorrencia).
  -- qtd_estoque ilegivel/ausente: a linha e pulada (nao zera estoque por engano). Preco so vale se > 0.
  DROP TABLE IF EXISTS pg_temp._asia_fs;
  CREATE TEMP TABLE _asia_fs (
    sku        text PRIMARY KEY,
    qty        int,
    sp         int,
    preco      numeric,
    previsao   jsonb,
    raw_id     uuid,
    sd         jsonb,
    ppv_id     uuid,
    variant_id uuid,
    product_id uuid,
    org_id     uuid,
    via_sku    boolean DEFAULT false,
    main_qty   int,
    other_qty  int,
    nq1 int, nd1 date, nq2 int, nd2 date, nq3 int, nd3 date
  ) ON COMMIT DROP;

  INSERT INTO _asia_fs (sku, qty, sp, preco, previsao)
  SELECT DISTINCT ON (x.sku) x.sku, GREATEST(x.q0, 0), CASE WHEN x.sp0 IS NULL THEN NULL ELSE GREATEST(x.sp0, 0) END, x.preco, x.previsao
    FROM (
      SELECT btrim(e.item ->> 'sku') AS sku,
             public.fn_safe_int(e.item ->> 'qtd_estoque') AS q0,
             public.fn_safe_int(e.item ->> 'qtd_estoque_em_sp') AS sp0,
             CASE WHEN public.fn_safe_num(e.item ->> 'preco') > 0
                   AND public.fn_safe_num(e.item ->> 'preco') <= 999999.9999
                  THEN round(public.fn_safe_num(e.item ->> 'preco'), 4) END AS preco,
             CASE WHEN jsonb_typeof(e.item -> 'previsao_entrega') = 'array' THEN e.item -> 'previsao_entrega' END AS previsao,
             e.ord
        FROM jsonb_array_elements(p_skus) WITH ORDINALITY AS e(item, ord)
       WHERE jsonb_typeof(e.item) = 'object'
    ) x
   WHERE x.sku IS NOT NULL AND x.sku <> '' AND x.q0 IS NOT NULL
   ORDER BY x.sku, x.ord DESC;
  GET DIAGNOSTICS v_validos = ROW_COUNT;
  v_descartados := v_seen - v_validos;

  -- PASSO 1: Bronze (supplier_products_raw.stock_data). Mantem o que a ingestao gravou e sobrepoe so o que o
  -- payload trouxe. So grava (e carimba stock_synced_at) se o stock_data mudou: 2a execucao = 0 linhas.
  -- stock_data nao entra no content_hash: nenhuma linha nova em supplier_products_raw_history.
  UPDATE public.supplier_products_raw spr
     SET stock_data      = n.sd,
         stock_hash      = encode(extensions.digest(n.sd::text, 'sha256'), 'hex'),
         stock_synced_at = now(),
         stock_status    = 'pending'::public.supplier_raw_status
    FROM (
      SELECT s.id,
             COALESCE(s.stock_data, '{}'::jsonb)
             || jsonb_build_object('qtd_estoque', f.qty)
             || CASE WHEN f.sp IS NOT NULL THEN jsonb_build_object('qtd_estoque_em_sp', f.sp) ELSE '{}'::jsonb END
             || CASE WHEN f.previsao IS NOT NULL THEN jsonb_build_object('previsao_entrega', f.previsao) ELSE '{}'::jsonb END AS sd
        FROM _asia_fs f
        JOIN public.supplier_products_raw s ON s.supplier_id = v_asia AND s.supplier_sku = f.sku
    ) n
   WHERE spr.id = n.id AND spr.stock_data IS DISTINCT FROM n.sd;
  GET DIAGNOSTICS v_bronze = ROW_COUNT;

  -- Releitura do Bronze (fonte unica daqui para frente) e vinculo Bronze -> Prata -> variante do Ouro.
  UPDATE _asia_fs f
     SET raw_id = spr.id,
         sd     = spr.stock_data
    FROM public.supplier_products_raw spr
   WHERE spr.supplier_id = v_asia AND spr.supplier_sku = f.sku;

  UPDATE _asia_fs f
     SET ppv_id = x.id, variant_id = x.variant_id
    FROM (SELECT DISTINCT ON (ppv.raw_id) ppv.raw_id, ppv.id, ppv.variant_id
            FROM public.produtos_padronizacao_variantes ppv
           WHERE ppv.supplier_id = v_asia AND ppv.raw_id IN (SELECT raw_id FROM _asia_fs WHERE raw_id IS NOT NULL)
           ORDER BY ppv.raw_id, ppv.updated_at DESC, ppv.id) x
   WHERE x.raw_id = f.raw_id;

  -- Prata ainda sem variante vinculada (ou sem Prata): resolve a variante ativa pelo SKU do fornecedor,
  -- como a versao anterior fazia. O valor continua vindo do Bronze; so e contado em ouro_por_sku.
  UPDATE _asia_fs f
     SET variant_id = x.id, via_sku = true
    FROM (SELECT DISTINCT ON (f2.sku) f2.sku, pv.id
            FROM _asia_fs f2
            JOIN public.product_variants pv
              ON pv.is_active = true AND (pv.supplier_sku = f2.sku OR pv.sku = 'ASIA-' || f2.sku)
            JOIN public.products p ON p.id = pv.product_id AND p.supplier_id = v_asia
           WHERE f2.variant_id IS NULL AND f2.raw_id IS NOT NULL
           ORDER BY f2.sku, pv.updated_at DESC NULLS LAST, pv.id) x
   WHERE x.sku = f.sku;

  -- Prata ligada a outra linha do Bronze (a do catalogo): casa pela variante ja resolvida.
  UPDATE _asia_fs f
     SET ppv_id = x.id
    FROM (SELECT DISTINCT ON (ppv.variant_id) ppv.variant_id, ppv.id
            FROM public.produtos_padronizacao_variantes ppv
           WHERE ppv.supplier_id = v_asia
             AND ppv.variant_id IN (SELECT variant_id FROM _asia_fs WHERE ppv_id IS NULL AND variant_id IS NOT NULL)
           ORDER BY ppv.variant_id, ppv.updated_at DESC, ppv.id) x
   WHERE x.variant_id = f.variant_id AND f.ppv_id IS NULL;

  UPDATE _asia_fs f
     SET product_id = pv.product_id, org_id = p.organization_id
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
   WHERE pv.id = f.variant_id;

  -- Valores normalizados a partir do Bronze: total, SP (principal), SC/demais = total - SP, janelas de reposicao.
  -- Sem qtd_estoque_em_sp no Bronze: tudo no principal (mesma convencao de trg_vss_sync_warehouse_from_qty).
  UPDATE _asia_fs f
     SET qty = GREATEST(public.fn_safe_int(f.sd ->> 'qtd_estoque'), 0),
         nq1 = public.fn_safe_int(f.sd -> 'previsao_entrega' -> 0 ->> 'quantidade'),
         nd1 = public.fn_spot_safe_date(f.sd -> 'previsao_entrega' -> 0 ->> 'data'),
         nq2 = public.fn_safe_int(f.sd -> 'previsao_entrega' -> 1 ->> 'quantidade'),
         nd2 = public.fn_spot_safe_date(f.sd -> 'previsao_entrega' -> 1 ->> 'data'),
         nq3 = public.fn_safe_int(f.sd -> 'previsao_entrega' -> 2 ->> 'quantidade'),
         nd3 = public.fn_spot_safe_date(f.sd -> 'previsao_entrega' -> 2 ->> 'data')
   WHERE f.sd IS NOT NULL;
  DELETE FROM _asia_fs WHERE raw_id IS NULL OR qty IS NULL;
  UPDATE _asia_fs
     SET main_qty  = LEAST(COALESCE(public.fn_safe_int(sd ->> 'qtd_estoque_em_sp'), qty), qty),
         other_qty = qty - LEAST(COALESCE(public.fn_safe_int(sd ->> 'qtd_estoque_em_sp'), qty), qty)
   WHERE true;
  UPDATE _asia_fs SET main_qty = GREATEST(main_qty, 0), other_qty = GREATEST(other_qty, 0) WHERE true;

  SELECT count(*) INTO v_aplicados FROM _asia_fs WHERE variant_id IS NOT NULL;
  SELECT count(*) INTO v_por_sku FROM _asia_fs WHERE via_sku;

  -- PASSO 2: Bronze -> Prata (produtos_padronizacao_variantes). Valores brutos (datas passadas ficam na Prata).
  UPDATE public.produtos_padronizacao_variantes ppv
     SET stock_quantity = f.qty,
         next_quantity_1 = f.nq1, next_date_1 = f.nd1,
         next_quantity_2 = f.nq2, next_date_2 = f.nd2,
         next_quantity_3 = f.nq3, next_date_3 = f.nd3,
         cost_price = COALESCE(f.preco, ppv.cost_price),
         stock_synced_at = now(),
         updated_at = now()
    FROM _asia_fs f
   WHERE ppv.id = f.ppv_id
     AND (ppv.stock_quantity IS DISTINCT FROM f.qty
       OR ppv.next_quantity_1 IS DISTINCT FROM f.nq1 OR ppv.next_date_1 IS DISTINCT FROM f.nd1
       OR ppv.next_quantity_2 IS DISTINCT FROM f.nq2 OR ppv.next_date_2 IS DISTINCT FROM f.nd2
       OR ppv.next_quantity_3 IS DISTINCT FROM f.nq3 OR ppv.next_date_3 IS DISTINCT FROM f.nd3
       OR (f.preco IS NOT NULL AND ppv.cost_price IS DISTINCT FROM f.preco));
  GET DIAGNOSTICS v_prata = ROW_COUNT;

  -- PASSO 3a: Ouro, variant_supplier_sources. Linha que nao existia e criada com a organizacao do produto
  -- (sem organization_id fixo); produto sem organizacao nao cria linha. Janelas vencidas viram NULL.
  INSERT INTO public.variant_supplier_sources AS vss (
    organization_id, variant_id, supplier_id, quantity, stock_main_warehouse, stock_other_warehouses,
    cost_price, source, last_synced_at, sync_status, stock_synced_at,
    next_quantity_1, next_date_1, next_quantity_2, next_date_2, next_quantity_3, next_date_3)
  SELECT f.org_id, f.variant_id, v_asia, f.qty, f.main_qty, f.other_qty,
         f.preco, 'silver_asia', now(), 'synced', now(),
         CASE WHEN f.nd1 >= CURRENT_DATE THEN f.nq1 END, CASE WHEN f.nd1 >= CURRENT_DATE THEN f.nd1 END,
         CASE WHEN f.nd2 >= CURRENT_DATE THEN f.nq2 END, CASE WHEN f.nd2 >= CURRENT_DATE THEN f.nd2 END,
         CASE WHEN f.nd3 >= CURRENT_DATE THEN f.nq3 END, CASE WHEN f.nd3 >= CURRENT_DATE THEN f.nd3 END
    FROM _asia_fs f
   WHERE f.variant_id IS NOT NULL AND f.org_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources e
                      WHERE e.variant_id = f.variant_id AND e.supplier_id = v_asia)
  ON CONFLICT (variant_id, supplier_id) DO NOTHING;
  GET DIAGNOSTICS v_vss_novos = ROW_COUNT;
  SELECT count(*) INTO v_sem_org FROM _asia_fs f
   WHERE f.variant_id IS NOT NULL AND f.org_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.variant_supplier_sources e WHERE e.variant_id = f.variant_id AND e.supplier_id = v_asia);

  WITH e AS (
    SELECT f.variant_id, f.product_id, f.qty, f.main_qty, f.other_qty, f.preco,
           CASE WHEN f.nd1 >= CURRENT_DATE THEN f.nq1 END AS q1, CASE WHEN f.nd1 >= CURRENT_DATE THEN f.nd1 END AS d1,
           CASE WHEN f.nd2 >= CURRENT_DATE THEN f.nq2 END AS q2, CASE WHEN f.nd2 >= CURRENT_DATE THEN f.nd2 END AS d2,
           CASE WHEN f.nd3 >= CURRENT_DATE THEN f.nq3 END AS q3, CASE WHEN f.nd3 >= CURRENT_DATE THEN f.nd3 END AS d3
      FROM _asia_fs f
     WHERE f.variant_id IS NOT NULL
  ), upd AS (
    UPDATE public.variant_supplier_sources vss
       SET quantity = e.qty, stock_main_warehouse = e.main_qty, stock_other_warehouses = e.other_qty,
           cost_price = COALESCE(e.preco, vss.cost_price),
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           last_synced_at = now(), sync_status = 'synced', stock_synced_at = now(), updated_at = now()
      FROM e
     WHERE vss.variant_id = e.variant_id AND vss.supplier_id = v_asia
       AND (vss.quantity IS DISTINCT FROM e.qty
         OR vss.stock_main_warehouse IS DISTINCT FROM e.main_qty
         OR vss.stock_other_warehouses IS DISTINCT FROM e.other_qty
         OR (e.preco IS NOT NULL AND vss.cost_price IS DISTINCT FROM e.preco)
         OR vss.next_quantity_1 IS DISTINCT FROM e.q1 OR vss.next_date_1 IS DISTINCT FROM e.d1
         OR vss.next_quantity_2 IS DISTINCT FROM e.q2 OR vss.next_date_2 IS DISTINCT FROM e.d2
         OR vss.next_quantity_3 IS DISTINCT FROM e.q3 OR vss.next_date_3 IS DISTINCT FROM e.d3)
    RETURNING e.product_id
  )
  SELECT count(*), COALESCE(array_agg(DISTINCT product_id) FILTER (WHERE product_id IS NOT NULL), '{}'::uuid[])
    INTO v_vss, v_pids2
    FROM upd;

  -- PASSO 3b: Ouro, product_variants (variante ativa). Para o vendedor so entram datas futuras (> hoje).
  WITH e AS (
    SELECT f.variant_id, f.qty,
           CASE WHEN f.nd1 > CURRENT_DATE THEN f.nq1 END AS q1, CASE WHEN f.nd1 > CURRENT_DATE THEN f.nd1 END AS d1,
           CASE WHEN f.nd2 > CURRENT_DATE THEN f.nq2 END AS q2, CASE WHEN f.nd2 > CURRENT_DATE THEN f.nd2 END AS d2,
           CASE WHEN f.nd3 > CURRENT_DATE THEN f.nq3 END AS q3, CASE WHEN f.nd3 > CURRENT_DATE THEN f.nd3 END AS d3
      FROM _asia_fs f
     WHERE f.variant_id IS NOT NULL
  ), upd AS (
    UPDATE public.product_variants pv
       SET stock_quantity = e.qty,
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           last_sync_at = now()
      FROM e
     WHERE pv.id = e.variant_id AND pv.is_active = true
       AND (pv.stock_quantity IS DISTINCT FROM e.qty
         OR pv.next_quantity_1 IS DISTINCT FROM e.q1 OR pv.next_date_1 IS DISTINCT FROM e.d1
         OR pv.next_quantity_2 IS DISTINCT FROM e.q2 OR pv.next_date_2 IS DISTINCT FROM e.d2
         OR pv.next_quantity_3 IS DISTINCT FROM e.q3 OR pv.next_date_3 IS DISTINCT FROM e.d3)
    RETURNING pv.product_id
  )
  SELECT count(*), COALESCE(array_agg(DISTINCT product_id) FILTER (WHERE product_id IS NOT NULL), '{}'::uuid[])
    INTO v_pv, v_pids
    FROM upd;

  v_pids := ARRAY(SELECT DISTINCT u FROM unnest(v_pids || v_pids2) AS u);

  -- PASSO 4a: total do produto (soma das variantes ativas) e swatches, so dos produtos tocados e so se mudou.
  -- fn_rebuild_color_swatches RETORNA jsonb: PERFORM nao grava nada, por isso o UPDATE explicito.
  IF cardinality(v_pids) > 0 THEN
    UPDATE public.products p
       SET stock_quantity = t.total, last_sync_at = now(), updated_at = now()
      FROM (SELECT pv.product_id, COALESCE(sum(pv.stock_quantity), 0)::int AS total
              FROM public.product_variants pv
             WHERE pv.product_id = ANY(v_pids) AND pv.is_active = true
             GROUP BY pv.product_id) t
     WHERE p.id = t.product_id AND p.stock_quantity IS DISTINCT FROM t.total;
    GET DIAGNOSTICS v_prod = ROW_COUNT;

    UPDATE public.products p
       SET color_swatches = s.sw
      FROM (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw FROM unnest(v_pids) AS x(id)) s
     WHERE p.id = s.id AND p.color_swatches IS DISTINCT FROM s.sw;
    GET DIAGNOSTICS v_swatches = ROW_COUNT;
  END IF;

  -- PASSO 4b: fecha o ciclo do Bronze so das linhas que chegaram a uma variante (sem variante fica pendente).
  UPDATE public.supplier_products_raw spr
     SET stock_status = 'processed'::public.supplier_raw_status, stock_processed_at = now()
    FROM _asia_fs f
   WHERE spr.id = f.raw_id AND f.variant_id IS NOT NULL
     AND spr.stock_status IS DISTINCT FROM 'processed'::public.supplier_raw_status;
  GET DIAGNOSTICS v_fechados = ROW_COUNT;

  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);
  PERFORM set_config('app.write_source', COALESCE(v_prev_src, ''), true);

  RETURN jsonb_build_object(
    'success', true,
    'vistos', v_seen,
    'validos', v_validos,
    'descartados', v_descartados,
    'aplicados', v_aplicados,
    'nao_encontrados', v_validos - v_aplicados,
    'erros', 0,
    'bronze_atualizado', v_bronze,
    'prata_atualizada', v_prata,
    'vss_criados', v_vss_novos,
    'vss_atualizados', v_vss,
    'pv_atualizados', v_pv,
    'produtos_recalc', v_prod,
    'swatches_refeitos', v_swatches,
    'bronze_fechado', v_fechados,
    'ouro_por_sku', v_por_sku,
    'vss_sem_organizacao', v_sem_org,
    'source', 'bronze_asia_via_prata',
    'guard_pv', 'datas_passadas_NAO_chegam_ao_gold_ASIA',
    'segundos', round(extract(epoch FROM clock_timestamp() - v_t0)::numeric, 1)
  );
END;
$function$
