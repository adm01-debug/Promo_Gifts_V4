-- Migration: 20261220193000_medallion_1_5_ingestao_asia_fast_sync_bronze_prata_ouro
-- Rollback: supabase/rollbacks/20261220193000_rollback.sql
--
-- Bloco 1.5 do plano Medallion (Opcao A): ingestao e estoque da Asia Import fluem so por Bronze -> Prata -> Ouro.
-- Itens do plano executados aqui: (1) edge function asia-ingestion (arquivo TS, na mesma PR), (3) fn_ingest_asia_product,
-- (4) fn_asia_stock_fast_sync. Item (2) (trocar o endpoint legado asia.ajung.site) NAO e feito: so medicao, ver PR.
-- Item (5) (alerta no n8n, #4667) e fora do repositorio.
--
-- O QUE FAZ:
--   1. fn_ingest_asia_product(jsonb): ON CONFLICT (supplier_id, supplier_reference) em vez de (supplier_id, supplier_sku).
--      Ambas as constraints existem no baseline (uq_supplier_product_raw e uq_spr_supplier_sku) e a funcao grava o mesmo
--      valor nas duas colunas. uq_spr_supplier_sku NAO e dropada (ha chamadores por sku, ex.: a edge function asia-ingestion).
--      Resto do corpo identico ao vivo (source_channel 'n8n_workflow' ja e aceito por chk_spr_source_channel).
--   2. fn_asia_stock_fast_sync(jsonb) reescrita set-based (mesma assinatura, mesmo chamador n8n/service_role):
--        Bronze  supplier_products_raw.stock_data   (so grava/carimba stock_synced_at se o stock_data mudou)
--        Prata   produtos_padronizacao_variantes    (estoque total, janelas de reposicao 1..3, custo se > 0)
--        Ouro    variant_supplier_sources           (quantity; stock_main_warehouse = SP; stock_other_warehouses = SC)
--                product_variants                   (variante ativa; datas futuras)
--                products.stock_quantity e color_swatches, so dos produtos que mudaram.
--      Sem organization_id fixo (vem de products.organization_id; produto sem organizacao nao cria linha de VSS).
--      Cada passo grava so o que muda (IS DISTINCT FROM): a 2a execucao seguida altera 0 linhas.
--      qtd_estoque ausente/ilegivel: a linha e descartada (a versao anterior transformava em 0 e zerava o estoque).
--   3. ACL: REVOKE EXECUTE de PUBLIC/anon/authenticated e GRANT a service_role nas duas funcoes (idempotente; o
--      Bloco 0.4, 20261220120000, ja faz o mesmo em fn_ingest_asia_product). Corpo/dono/SECURITY preservados.
--   4. ADD COLUMN IF NOT EXISTS stock_synced_at (ppv e vss): idempotente, as mesmas colunas dos Blocos 0.1/0.2.
--
-- INTERPRETACAO DO SPLIT DE ARMAZEM (NAO VERIFICADO contra a API da Asia): qtd_estoque = total; qtd_estoque_em_sp = parte
-- em SP (docs/suppliers/asia-import-fontes-de-dados.md linhas 106-107). SP -> stock_main_warehouse; SC/demais = total - SP.
-- Sem qtd_estoque_em_sp no Bronze, tudo vai para o principal (mesma regra de trg_vss_sync_warehouse_from_qty).
-- stock_main_warehouse/stock_other_warehouses existem so em variant_supplier_sources (baseline); a Prata NAO tem essas
-- colunas e nenhuma DDL nova foi criada para elas.
--
-- BASE USADA (reconstruida; sem leitura de producao nesta rodada): baseline 20261210160000 + migrations da main com
-- versao > 20261210160000 (recibos em supabase/MIGRATIONS_SYNC_LOG.md). md5 de pg_get_functiondef:
--   fn_ingest_asia_product(jsonb)   4fc62f17c735f0b1e78302a1d4f72570  (search_path public, extensions; baseline linha 32116)
--                                   af8f2140eba07080f86dc3d9d609e781  (mesmo corpo com search_path achatado para `public`)
--   fn_asia_stock_fast_sync(jsonb)  046c321c5ffafad056a1dd9eedf86259  (baseline linha 15723; nenhuma migration posterior redefine)
-- A segunda variante de fn_ingest_asia_product existe porque 20261223130000 (restaura search_path) pode ainda nao estar
-- aplicada em producao (o recibo dela esta como pendente no log); esta migration deixa o search_path em `public, extensions`
-- (digest() sem qualificar precisa de extensions).
-- TRAVA DE DERIVA: se a definicao viva nao for nenhuma das bases acima nem a desta migration, aborta antes de alterar.
--
-- CONSULTAS DE CONFERENCIA EM PRODUCAO (somente leitura; rodar ANTES de aplicar; o plano cita numeros NAO VERIFICADOS):
--   -- a) md5 vivos
--   SELECT p.oid::regprocedure, md5(pg_get_functiondef(p.oid)), p.proacl, p.proconfig FROM pg_proc p
--    WHERE p.proname IN ('fn_ingest_asia_product','fn_asia_stock_fast_sync');
--   -- b) cobertura da Prata da Asia (se muitas linhas sem variant_id, o estoque chega ao Ouro pelo SKU: ouro_por_sku)
--   SELECT count(*) AS bronze, count(ppv.id) AS prata, count(ppv.variant_id) AS prata_com_variante
--     FROM supplier_products_raw spr LEFT JOIN produtos_padronizacao_variantes ppv ON ppv.raw_id = spr.id
--    WHERE spr.supplier_id = 'd2734e23-d633-4819-bb15-e51aa44e2118';
--   -- c) as duas constraints unicas do Bronze
--   SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
--    WHERE conrelid = 'public.supplier_products_raw'::regclass AND contype = 'u';
--   -- d) anon sem EXECUTE
--   SELECT has_function_privilege('anon','public.fn_ingest_asia_product(jsonb)','EXECUTE'),
--          has_function_privilege('anon','public.fn_asia_stock_fast_sync(jsonb)','EXECUTE');
--
-- Dependencias (devem existir antes): fn_spot_safe_date (Bloco 0.1, 20261220130000), fn_rebuild_color_swatches,
-- fn_safe_int, fn_safe_num. A migration aborta se faltar alguma.

SET LOCAL lock_timeout = '15s';

-- ---------------------------------------------------------------------------------------------------------------
-- Trava de deriva e dependencias
-- ---------------------------------------------------------------------------------------------------------------
DO $trava$
DECLARE
  v_md5 text;
BEGIN
  IF to_regprocedure('public.fn_ingest_asia_product(jsonb)') IS NULL
     OR to_regprocedure('public.fn_asia_stock_fast_sync(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'deriva: fn_ingest_asia_product(jsonb) ou fn_asia_stock_fast_sync(jsonb) nao existe em producao';
  END IF;

  v_md5 := md5(pg_get_functiondef('public.fn_ingest_asia_product(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('4fc62f17c735f0b1e78302a1d4f72570', 'af8f2140eba07080f86dc3d9d609e781', '4c38e31d3290ae785b6cdb416a32b807') THEN
    RAISE EXCEPTION 'deriva: fn_ingest_asia_product em producao difere da base usada (esperado 4fc62f17... ou af8f2140..., veio %)', v_md5;
  END IF;

  v_md5 := md5(pg_get_functiondef('public.fn_asia_stock_fast_sync(jsonb)'::regprocedure));
  IF v_md5 NOT IN ('046c321c5ffafad056a1dd9eedf86259', 'c4aaa2dc5402ccc1aa96e2c56ce4b0f2') THEN
    RAISE EXCEPTION 'deriva: fn_asia_stock_fast_sync em producao difere da base usada (esperado 046c321c..., veio %)', v_md5;
  END IF;

  IF to_regprocedure('public.fn_spot_safe_date(text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia: public.fn_spot_safe_date(text) nao existe (Bloco 0.1, 20261220130000, deve ser aplicado antes)';
  END IF;
  IF to_regprocedure('public.fn_rebuild_color_swatches(uuid)') IS NULL
     OR to_regprocedure('public.fn_safe_int(text)') IS NULL
     OR to_regprocedure('public.fn_safe_num(text)') IS NULL THEN
    RAISE EXCEPTION 'dependencia: fn_rebuild_color_swatches(uuid), fn_safe_int(text) ou fn_safe_num(text) nao existe';
  END IF;
END
$trava$;

-- Colunas (idempotente; os Blocos 0.1 e 0.2 criam as mesmas)
ALTER TABLE public.produtos_padronizacao_variantes ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;
ALTER TABLE public.variant_supplier_sources        ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. fn_ingest_asia_product: alvo do conflito = chave natural do Bronze (supplier_id, supplier_reference)
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_ingest_asia_product(p_prod jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $fn$
DECLARE
  v_ASIA    uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_parent  text := p_prod->>'referencia';
  v_var     jsonb;
  v_var_ref text;
  v_content jsonb;
  v_stock   jsonb;
  v_props   jsonb;
  v_chash   text;
  v_shash   text;
  v_vars    int := 0;
BEGIN
  IF v_parent IS NULL OR jsonb_typeof(p_prod->'variacoes') <> 'array' THEN
    RETURN jsonb_build_object('success', false, 'error', 'payload_invalido', 'parent', v_parent);
  END IF;

  -- Normaliza propriedades: OBJETO ou ARRAY de {slug, valor/value}
  IF jsonb_typeof(p_prod->'propriedades') = 'array' THEN
    SELECT COALESCE(jsonb_object_agg(slug, valor), '{}'::jsonb) INTO v_props
    FROM (
      SELECT DISTINCT ON (e->>'slug')
             e->>'slug' AS slug,
             COALESCE(e->>'valor', e->>'value') AS valor
      FROM jsonb_array_elements(p_prod->'propriedades') WITH ORDINALITY AS x(e, ord)
      WHERE NULLIF(e->>'slug', '') IS NOT NULL
      ORDER BY e->>'slug', ord
    ) d;
  ELSIF jsonb_typeof(p_prod->'propriedades') = 'object' THEN
    v_props := p_prod->'propriedades';
  ELSE
    v_props := '{}'::jsonb;
  END IF;

  FOR v_var IN SELECT * FROM jsonb_array_elements(p_prod->'variacoes')
  LOOP
    -- Canal 1 NOVO (asia.ajung.site): variações têm 'sku' (ex: CAD005-AZ)
    -- Canal 1 LEGADO: variações tinham 'referencia'
    v_var_ref := COALESCE(
      NULLIF(TRIM(v_var->>'sku'),        ''),
      NULLIF(TRIM(v_var->>'referencia'), '')
    );
    CONTINUE WHEN v_var_ref IS NULL;
    v_vars := v_vars + 1;

    v_content := jsonb_strip_nulls(jsonb_build_object(
      'referencia',          v_parent,
      'var_referencia',      v_var_ref,
      'nome',                p_prod->>'nome',
      'descricao',           p_prod->>'descricao',
      'preco',               v_var->>'preco',
      'imagem',              COALESCE(v_var->>'imagem', p_prod->>'imagem'),
      'galeria',             COALESCE(p_prod->'galeria', '[]'::jsonb),
      'video',               p_prod->>'video',
      'ncm',                 COALESCE(v_var->>'ncm', v_props->>'ncm', p_prod->>'ncm'),
      -- Dimensões: novo API usa objeto 'dimensoes_cm', legado usava campos soltos
      'altura',              COALESCE(p_prod->'dimensoes_cm'->>'altura',      p_prod->>'altura'),
      'largura',             COALESCE(p_prod->'dimensoes_cm'->>'largura',     p_prod->>'largura'),
      'comprimento',         COALESCE(p_prod->'dimensoes_cm'->>'comprimento', p_prod->>'comprimento'),
      -- Peso: novo API usa 'peso_kg', legado usava 'peso'
      'peso',                COALESCE(p_prod->>'peso_kg', p_prod->>'peso'),
      'status',              p_prod->>'status',
      'promocao',            p_prod->>'promocao',
      'origem_faturamento',  p_prod->>'origem_faturamento',
      'propriedades',        v_props,
      'categorias',          COALESCE(p_prod->'categorias', '{}'::jsonb),
      'tags',                COALESCE(p_prod->'tags',       '{}'::jsonb),
      'embalagem',           COALESCE(p_prod->'embalagem',  '{}'::jsonb),
      'atributos',           COALESCE(v_var->'atributos',   '{}'::jsonb),
      'var_cor_nome',        COALESCE(
                               v_var->'atributos'->'cor'->>'value',
                               v_var->'atributos'->'cor'->>'valor',
                               v_var->>'cor'
                             ),
      'var_cor_hex',         COALESCE(
                               v_var->'atributos'->'cor'->>'hexadecimal',
                               v_var->'atributos'->'cor'->>'hex',
                               v_var->>'cor_hex'
                             ),
      'var_capacidade',      v_var->>'capacidade',
      'var_volume',          v_var->>'volume'
    ));

    v_stock := jsonb_build_object(
      'qtd_estoque',       COALESCE(public.fn_safe_int(v_var->>'qtd_estoque'),       0),
      'qtd_estoque_em_sp', COALESCE(public.fn_safe_int(v_var->>'qtd_estoque_em_sp'), 0),
      'previsao_entrega',  COALESCE(v_var->'previsao_entrega', '[]'::jsonb)
    );

    -- content_hash é GENERATED COLUMN — NÃO inserir, o Postgres calcula automaticamente
    v_chash := encode(digest(v_content::text, 'sha256'), 'hex');
    v_shash := encode(digest(v_stock::text,   'sha256'), 'hex');

    INSERT INTO public.supplier_products_raw AS spr (
      supplier_id, supplier_reference, supplier_sku,
      raw_data,
      stock_data, stock_hash, stock_status, stock_synced_at,
      source_channel, source_endpoint,
      status, images_status
    ) VALUES (
      v_ASIA, v_var_ref, v_var_ref,
      v_content,
      v_stock, v_shash, 'pending'::supplier_raw_status, now(),
      'n8n_workflow', 'asia.ajung.site/api/products',
      'pending'::supplier_raw_status, 'pending'::supplier_raw_status
    )
    -- Alvo de conflito = chave natural do Bronze (fornecedor + referencia), constraint uq_supplier_product_raw.
    -- uq_spr_supplier_sku (supplier_id, supplier_sku) continua existindo: NAO dropar enquanto houver chamador por sku.
    ON CONFLICT (supplier_id, supplier_reference) DO UPDATE SET
      raw_data           = EXCLUDED.raw_data,
      supplier_sku       = EXCLUDED.supplier_sku,
      -- content_hash é GENERATED: atualiza automaticamente quando raw_data muda
      -- Status: pending só se conteúdo mudou (compara hash atual com novo esperado)
      status             = CASE WHEN spr.content_hash IS DISTINCT FROM v_chash
                                THEN 'pending'::supplier_raw_status
                                ELSE spr.status
                           END,
      stock_data         = EXCLUDED.stock_data,
      stock_hash         = EXCLUDED.stock_hash,
      stock_status       = CASE WHEN spr.stock_hash IS DISTINCT FROM EXCLUDED.stock_hash
                                THEN 'pending'::supplier_raw_status
                                ELSE spr.stock_status
                           END,
      stock_synced_at    = now(),
      source_channel     = EXCLUDED.source_channel,
      source_endpoint    = EXCLUDED.source_endpoint,
      updated_at         = now();
  END LOOP;

  RETURN jsonb_build_object('success', true, 'parent', v_parent, 'variacoes', v_vars);
END;
$fn$;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. fn_asia_stock_fast_sync: Bronze -> Prata -> Ouro, set-based
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_asia_stock_fast_sync(p_skus jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $fn$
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
         other_qty = qty - LEAST(COALESCE(public.fn_safe_int(sd ->> 'qtd_estoque_em_sp'), qty), qty);
  UPDATE _asia_fs SET main_qty = GREATEST(main_qty, 0), other_qty = GREATEST(other_qty, 0);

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
$fn$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. ACL: nenhuma das duas e chamavel por anon/authenticated (CREATE OR REPLACE preserva dono e ACL; aqui so se garante)
-- ---------------------------------------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.fn_ingest_asia_product(jsonb)  FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.fn_ingest_asia_product(jsonb)  TO service_role;
REVOKE EXECUTE ON FUNCTION public.fn_asia_stock_fast_sync(jsonb) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.fn_asia_stock_fast_sync(jsonb) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Pos-check fail-closed: dono, SECURITY, search_path e ACL como o esperado
-- ---------------------------------------------------------------------------------------------------------------
DO $pos$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.fn_ingest_asia_product(jsonb)'::regprocedure
                    AND pg_get_userbyid(p.proowner) = 'postgres' AND NOT p.prosecdef
                    AND p.proconfig = ARRAY['search_path=public, extensions']) THEN
    RAISE EXCEPTION 'pos-check: fn_ingest_asia_product com dono/SECURITY/search_path inesperado';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'public.fn_asia_stock_fast_sync(jsonb)'::regprocedure
                    AND pg_get_userbyid(p.proowner) = 'postgres' AND p.prosecdef
                    AND p.proconfig = ARRAY['search_path=pg_catalog, public, extensions, pg_temp']) THEN
    RAISE EXCEPTION 'pos-check: fn_asia_stock_fast_sync com dono/SECURITY/search_path inesperado';
  END IF;
  IF has_function_privilege('anon', 'public.fn_ingest_asia_product(jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_ingest_asia_product(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.fn_asia_stock_fast_sync(jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.fn_asia_stock_fast_sync(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.fn_ingest_asia_product(jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.fn_asia_stock_fast_sync(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'pos-check: ACL das funcoes Asia diferente do esperado (anon/authenticated sem EXECUTE, service_role com)';
  END IF;
END
$pos$;
