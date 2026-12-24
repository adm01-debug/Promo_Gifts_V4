-- Migration: 20261220130000_medallion_0_1_estoque_spot_bronze_prata_ouro
-- Rollback: supabase/rollbacks/20261220130000_rollback.sql
--
-- Bloco 0.1 do plano Medallion (Opcao A): estoque SPOT passa a fluir SO por Bronze -> Prata -> Ouro.
--
-- CAUSA RAIZ PRINCIPAL (estoque SPOT parado desde 05/12; conferida em producao, somente leitura):
--   A SPOT responde HTTP 200 (~1,1 MB) toda hora, mas a Fase 2 do harvest so le respostas com
--   started_at > now() - 60 min e o harvest roda so as :25 (cron 324). O pedido de estoque sai no harvest
--   anterior, entao a resposta tem ~60 min, cai fora da janela e o UPDATE final a marca 'timeout'.
--   Correcao: janela da Fase 2 (stocks) e do marcador de timeout de 'stocks' passam a 150 min (Fase 1/auth
--   continua em 60 min). A resposta ainda fica em net._http_response por algumas horas: o 1o harvest
--   pos-apply ja a processa.
-- SEGUNDA CAUSA (ping-pong; versao viva de producao, lida em 10/12/2026 ~17h30, somente leitura; md5 abaixo):
--   * fn_import_stock_from_spot grava o payload direto em variant_supplier_sources e product_variants e,
--     no fim, faz UPDATE supplier_products_raw SET stock_status='processed', stock_synced_at=now()
--     SEM gravar stock_data (corpo vivo, linha 146).
--   * fn_spot_stock_fast_sync usa max(stock_synced_at) no guard de 6h (linhas 25-31) e le
--     stock_data->>'Quantity' do Bronze (linha 40) para sobrescrever VSS e product_variants.
--   * fn_spot_stock_collect_harvest chama a importacao (linha 133) e logo depois o fast_sync (linha 143).
--   Resultado: o carimbo novo libera o guard e o fast_sync regrava no Ouro o stock_data VELHO
--   (ping-pong, reproduzido em Postgres descartavel: estoque 100 -> 5 e 0 -> 7 na mesma transacao).
--   Alem disso: data malformada no payload derruba o SKU inteiro (22007/22008) e a Prata nunca recebe
--   estoque nem janelas de reposicao da SPOT.
--
-- O QUE FAZ:
--   1. ADD COLUMN IF NOT EXISTS stock_synced_at (produtos_padronizacao_variantes e variant_supplier_sources).
--      Idempotente: o Bloco 0.2 cria as mesmas colunas em outra PR.
--   2. fn_spot_safe_date(text) (nova, imutavel): data invalida/vazia vira NULL em vez de abortar.
--   3. fn_spot_ingest_stocks_to_bronze(jsonb) (nova): 1 UPDATE set-based em supplier_products_raw
--      (stock_data, stock_hash, stock_synced_at, stock_status=pending se o hash mudou). Nao toca
--      content_hash, entao nao cria linha em supplier_products_raw_history.
--   4. fn_spot_stock_fast_sync() reescrita em 4 passos set-based, so grava o que muda:
--      Bronze -> Prata -> VSS -> product_variants -> rebuild de color_swatches (UPDATE explicito, so dos
--      produtos alterados) -> is_stockout -> fecha o ciclo do Bronze. Segunda execucao seguida = 0 linhas.
--   5. fn_spot_stock_collect_harvest(): janela de 150 min na Fase 2; grava o Bronze e chama o fast_sync
--      (nao importa mais direto no Ouro).
--   6. fn_import_stock_from_spot(jsonb): vira wrapper dos dois acima (sem organization_id fixo) e perde
--      EXECUTE de PUBLIC/anon/authenticated (ficam postgres e service_role).
--   Supera as PRs #4744 e #4480 e evolui a #4896 (so consertava o to_jsonb). NAO inclui o recalculo de
--   stock_daily_summary / refresh das MVs (item 6 do plano): etapa posterior, depois que 0.1 e 0.2 estabilizarem.
--
-- BASE USADA (versao viva, md5 de pg_get_functiondef em producao):
--   fn_import_stock_from_spot(jsonb)      b05d74ceac6b7a291fba134caffa8f82
--   fn_spot_stock_fast_sync()             298d558edf65f78c2f73ad1c356af141
--   fn_spot_stock_collect_harvest()       0da48ab31ccf4c028d1a789f3f9c937c
-- TRAVA DE DERIVA: se alguma das tres estiver diferente (e nao ja for a versao nova), a migration aborta
-- antes de alterar qualquer coisa.

SET LOCAL lock_timeout = '15s';

DO $trava$
DECLARE
  r record;
  v_md5 text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('public.fn_import_stock_from_spot(jsonb)'::text,  'b05d74ceac6b7a291fba134caffa8f82'::text,  'a6ff14b670f111763d51a8398034ab17'::text),
      ('public.fn_spot_stock_fast_sync()',              '298d558edf65f78c2f73ad1c356af141',        '2e6d805c8cdd9d418e3c4fc1563b3283'),
      ('public.fn_spot_stock_collect_harvest()',        '0da48ab31ccf4c028d1a789f3f9c937c',        'a8a5a7451710e77b6be33755e807cf94')
    ) AS t(assinatura, md5_producao, md5_nova)
  LOOP
    v_md5 := md5(pg_get_functiondef(r.assinatura::regprocedure));
    IF v_md5 NOT IN (r.md5_producao, r.md5_nova) THEN
      RAISE EXCEPTION 'deriva: % em producao difere da base usada (esperado %)', r.assinatura, r.md5_producao;
    END IF;
  END LOOP;
END
$trava$;

-- 1. Colunas (idempotente; o Bloco 0.2 faz o mesmo em outra PR)
ALTER TABLE public.produtos_padronizacao_variantes ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;
ALTER TABLE public.variant_supplier_sources        ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;

-- 2. Funcao auxiliar
-- Data de janela de reposicao da SPOT: so aceita AAAA-MM-DD (com ou sem hora) que exista no calendario.
-- Vazio, texto livre ou data impossivel (ex.: 2026-02-31) viram NULL em vez de abortar o lote inteiro (22007/22008).
CREATE OR REPLACE FUNCTION public.fn_spot_safe_date(p_txt text)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
BEGIN
  IF p_txt IS NULL OR p_txt !~ '^\d{4}-\d{2}-\d{2}' THEN
    RETURN NULL;
  END IF;
  RETURN left(p_txt, 10)::date;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$fn$;

-- 3. Bronze
-- Camada Bronze: grava o payload de estoque da SPOT em supplier_products_raw.stock_*.
-- Um unico UPDATE set-based. Nao escreve em Prata nem em Ouro (isso e da fn_spot_stock_fast_sync).
-- stock_data nao entra no content_hash do Bronze: nenhuma linha nova em supplier_products_raw_history.
CREATE OR REPLACE FUNCTION public.fn_spot_ingest_stocks_to_bronze(p_stocks jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, extensions, pg_temp
AS $fn$
DECLARE
  v_sid        CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_received   int;
  v_valid      int;
  v_matched    int;
  v_changed    int;
BEGIN
  IF p_stocks IS NULL OR jsonb_typeof(p_stocks) <> 'array' THEN
    RAISE EXCEPTION 'fn_spot_ingest_stocks_to_bronze: payload de estoque deve ser um array jsonb'
      USING ERRCODE = '22023';
  END IF;

  v_received := jsonb_array_length(p_stocks);

  WITH items AS (
    SELECT btrim(i.item ->> 'Sku') AS sku, i.item, i.ord
    FROM jsonb_array_elements(p_stocks) WITH ORDINALITY AS i(item, ord)
    WHERE jsonb_typeof(i.item) = 'object'
  ), dedup AS (          -- SKU repetido no payload: vale a ultima ocorrencia
    SELECT DISTINCT ON (sku)
           sku, item,
           encode(extensions.digest(item::text, 'sha256'), 'hex') AS h
    FROM items
    WHERE sku IS NOT NULL AND sku <> ''
    ORDER BY sku, ord DESC
  ), alvo AS (
    SELECT spr.id, d.item, d.h, (spr.stock_hash IS DISTINCT FROM d.h) AS mudou
    FROM dedup d
    JOIN public.supplier_products_raw spr
      ON spr.supplier_id = v_sid AND spr.supplier_sku = d.sku
  ), gravou AS (
    UPDATE public.supplier_products_raw spr
       SET stock_data      = a.item,
           stock_hash      = a.h,
           stock_synced_at = now(),
           stock_status    = CASE WHEN a.mudou THEN 'pending'::public.supplier_raw_status
                                  ELSE spr.stock_status END
      FROM alvo a
     WHERE spr.id = a.id
    RETURNING a.mudou
  )
  SELECT (SELECT count(*) FROM dedup),
         (SELECT count(*) FROM gravou),
         (SELECT count(*) FROM gravou WHERE mudou)
    INTO v_valid, v_matched, v_changed;

  RETURN jsonb_build_object(
    'items_received',     v_received,
    'items_valid',        v_valid,
    'bronze_updated',     v_matched,
    'bronze_changed',     v_changed,
    'bronze_unchanged',   v_matched - v_changed,
    'skus_not_in_bronze', v_valid - v_matched,
    'at',                 now()
  );
END;
$fn$;

-- 4. Bronze -> Prata -> Ouro
-- Bronze (stock_data) -> Prata (produtos_padronizacao_variantes) -> Ouro (variant_supplier_sources + product_variants).
-- Set-based, cada passo grava so o que muda (IS DISTINCT FROM): a 2a execucao seguida altera 0 linhas.
CREATE OR REPLACE FUNCTION public.fn_spot_stock_fast_sync()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $fn$
DECLARE
  v_sid        CONSTANT uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_prata      int := 0;
  v_vss        int := 0;
  v_pv         int := 0;
  v_swatches   int := 0;
  v_fixed      int := 0;
  v_closed     int := 0;
  v_sem_vinculo int := 0;
  v_pids       uuid[];
  v_bronze_at  timestamptz;
  v_prev_bulk  text := current_setting('app.bulk_import_mode', true);
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_fast_sync')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'synced_at', now());
  END IF;

  -- GUARD bronze velho: sem escrita de estoque SPOT no bronze nas ultimas 6h, nada e regravado e o job
  -- falha (fn_cron_safe_run/pg_cron registram). Carimbos: stock_synced_at (fn_spot_ingest_stocks_to_bronze,
  -- upsert_supplier_stock_raw) e stock_data->>'_updated_at' (fn_upsert_stocks_bulk_spot, n8n).
  -- ANTI-REGRESSAO: NAO REMOVER.
  SELECT GREATEST(
           max(stock_synced_at),
           max(CASE WHEN stock_data ->> '_updated_at' ~ '^\d{4}-\d{2}-\d{2}'
                    THEN (stock_data ->> '_updated_at')::timestamptz END))
    INTO v_bronze_at
    FROM public.supplier_products_raw
   WHERE supplier_id = v_sid AND stock_data IS NOT NULL AND stock_data ? 'Quantity';
  IF v_bronze_at IS NULL OR v_bronze_at < now() - interval '6 hours' THEN
    RAISE EXCEPTION 'fn_spot_stock_fast_sync: estoque SPOT no bronze desatualizado (ultima escrita: %, limite 6h) — feed SPOT parado; nada foi regravado', COALESCE(v_bronze_at::text, 'nunca')
      USING ERRCODE = 'P0001',
            HINT = 'Conferir a coleta horaria spot-stock-collect-harvest (spot_stock_collect_log) e o feed da SPOT.';
  END IF;

  -- Origem de escrita automatica (nao cria trava falsa em products.locked_fields) e modo lote
  -- (fn_trigger_rebuild_swatches_on_variant sai sem fazer nada; o rebuild e explicito no PASSO 4).
  PERFORM set_config('app.write_source', 'pipeline_stock', true);
  PERFORM set_config('app.bulk_import_mode', 'true', true);

  -- PASSO 1: Bronze -> Prata. Valores brutos (inclui datas passadas: ficam preservadas na Prata).
  -- Quantity ilegivel: a linha e pulada (nao zera estoque por engano). Data malformada vira NULL.
  WITH s AS (
    SELECT spr.id AS raw_id,
      GREATEST(public.fn_safe_int(spr.stock_data ->> 'Quantity'), 0) AS qty,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity1') AS nq1, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate1') AS nd1,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity2') AS nq2, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate2') AS nd2,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity3') AS nq3, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate3') AS nd3,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity4') AS nq4, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate4') AS nd4,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity5') AS nq5, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate5') AS nd5,
      public.fn_safe_int(spr.stock_data ->> 'NextQuantity6') AS nq6, public.fn_spot_safe_date(spr.stock_data ->> 'NextDate6') AS nd6
    FROM public.supplier_products_raw spr
    WHERE spr.supplier_id = v_sid
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
      AND public.fn_safe_int(spr.stock_data ->> 'Quantity') IS NOT NULL
  )
  UPDATE public.produtos_padronizacao_variantes ppv
     SET stock_quantity = s.qty,
           next_quantity_1 = s.nq1, next_date_1 = s.nd1,
           next_quantity_2 = s.nq2, next_date_2 = s.nd2,
           next_quantity_3 = s.nq3, next_date_3 = s.nd3,
           next_quantity_4 = s.nq4, next_date_4 = s.nd4,
           next_quantity_5 = s.nq5, next_date_5 = s.nd5,
           next_quantity_6 = s.nq6, next_date_6 = s.nd6,
         stock_synced_at = now(),
         updated_at = now()
    FROM s
   WHERE ppv.supplier_id = v_sid AND ppv.raw_id = s.raw_id
     AND (ppv.stock_quantity IS DISTINCT FROM s.qty
        OR ppv.next_quantity_1 IS DISTINCT FROM s.nq1 OR ppv.next_date_1 IS DISTINCT FROM s.nd1
        OR ppv.next_quantity_2 IS DISTINCT FROM s.nq2 OR ppv.next_date_2 IS DISTINCT FROM s.nd2
        OR ppv.next_quantity_3 IS DISTINCT FROM s.nq3 OR ppv.next_date_3 IS DISTINCT FROM s.nd3
        OR ppv.next_quantity_4 IS DISTINCT FROM s.nq4 OR ppv.next_date_4 IS DISTINCT FROM s.nd4
        OR ppv.next_quantity_5 IS DISTINCT FROM s.nq5 OR ppv.next_date_5 IS DISTINCT FROM s.nd5
        OR ppv.next_quantity_6 IS DISTINCT FROM s.nq6 OR ppv.next_date_6 IS DISTINCT FROM s.nd6);
  GET DIAGNOSTICS v_prata = ROW_COUNT;

  SELECT count(*) INTO v_sem_vinculo
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
   WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NULL
     AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity';

  -- PASSO 2: Prata -> Ouro (variant_supplier_sources). Janelas ja vencidas viram NULL (mesmo criterio de
  -- trg_zz_sanitize_restock_dates), por isso a comparacao e feita contra o valor ja saneado: sem regravar a cada hora.
  WITH e AS (
    SELECT DISTINCT ON (ppv.variant_id)
      ppv.variant_id, ppv.stock_quantity AS qty,
      CASE WHEN ppv.next_date_1 >= CURRENT_DATE THEN ppv.next_quantity_1 END AS q1,
      CASE WHEN ppv.next_date_1 >= CURRENT_DATE THEN ppv.next_date_1 END AS d1,
      CASE WHEN ppv.next_date_2 >= CURRENT_DATE THEN ppv.next_quantity_2 END AS q2,
      CASE WHEN ppv.next_date_2 >= CURRENT_DATE THEN ppv.next_date_2 END AS d2,
      CASE WHEN ppv.next_date_3 >= CURRENT_DATE THEN ppv.next_quantity_3 END AS q3,
      CASE WHEN ppv.next_date_3 >= CURRENT_DATE THEN ppv.next_date_3 END AS d3,
      CASE WHEN ppv.next_date_4 >= CURRENT_DATE THEN ppv.next_quantity_4 END AS q4,
      CASE WHEN ppv.next_date_4 >= CURRENT_DATE THEN ppv.next_date_4 END AS d4,
      CASE WHEN ppv.next_date_5 >= CURRENT_DATE THEN ppv.next_quantity_5 END AS q5,
      CASE WHEN ppv.next_date_5 >= CURRENT_DATE THEN ppv.next_date_5 END AS d5,
      CASE WHEN ppv.next_date_6 >= CURRENT_DATE THEN ppv.next_quantity_6 END AS q6,
      CASE WHEN ppv.next_date_6 >= CURRENT_DATE THEN ppv.next_date_6 END AS d6
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
    WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NOT NULL AND ppv.stock_quantity IS NOT NULL
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
    ORDER BY ppv.variant_id, ppv.updated_at DESC
  )
  UPDATE public.variant_supplier_sources vss
     SET quantity = e.qty, stock_main_warehouse = e.qty,
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           next_quantity_4 = e.q4, next_date_4 = e.d4,
           next_quantity_5 = e.q5, next_date_5 = e.d5,
           next_quantity_6 = e.q6, next_date_6 = e.d6,
         source = 'silver_spot', last_synced_at = now(), stock_synced_at = now(), updated_at = now()
    FROM e
   WHERE vss.variant_id = e.variant_id AND vss.supplier_id = v_sid
     AND (vss.quantity IS DISTINCT FROM e.qty OR vss.stock_main_warehouse IS DISTINCT FROM e.qty
        OR vss.next_quantity_1 IS DISTINCT FROM e.q1 OR vss.next_date_1 IS DISTINCT FROM e.d1
        OR vss.next_quantity_2 IS DISTINCT FROM e.q2 OR vss.next_date_2 IS DISTINCT FROM e.d2
        OR vss.next_quantity_3 IS DISTINCT FROM e.q3 OR vss.next_date_3 IS DISTINCT FROM e.d3
        OR vss.next_quantity_4 IS DISTINCT FROM e.q4 OR vss.next_date_4 IS DISTINCT FROM e.d4
        OR vss.next_quantity_5 IS DISTINCT FROM e.q5 OR vss.next_date_5 IS DISTINCT FROM e.d5
        OR vss.next_quantity_6 IS DISTINCT FROM e.q6 OR vss.next_date_6 IS DISTINCT FROM e.d6);
  GET DIAGNOSTICS v_vss = ROW_COUNT;

  -- PASSO 3: Prata -> Ouro (product_variants). Para o vendedor so entram datas futuras (> hoje).
  -- So grava o que mudou: variante inalterada nao dispara trg_sync_variant_to_product.
  WITH e AS (
    SELECT DISTINCT ON (ppv.variant_id)
      ppv.variant_id, ppv.stock_quantity AS qty,
      CASE WHEN ppv.next_date_1 > CURRENT_DATE THEN ppv.next_quantity_1 END AS q1,
      CASE WHEN ppv.next_date_1 > CURRENT_DATE THEN ppv.next_date_1 END AS d1,
      CASE WHEN ppv.next_date_2 > CURRENT_DATE THEN ppv.next_quantity_2 END AS q2,
      CASE WHEN ppv.next_date_2 > CURRENT_DATE THEN ppv.next_date_2 END AS d2,
      CASE WHEN ppv.next_date_3 > CURRENT_DATE THEN ppv.next_quantity_3 END AS q3,
      CASE WHEN ppv.next_date_3 > CURRENT_DATE THEN ppv.next_date_3 END AS d3,
      CASE WHEN ppv.next_date_4 > CURRENT_DATE THEN ppv.next_quantity_4 END AS q4,
      CASE WHEN ppv.next_date_4 > CURRENT_DATE THEN ppv.next_date_4 END AS d4,
      CASE WHEN ppv.next_date_5 > CURRENT_DATE THEN ppv.next_quantity_5 END AS q5,
      CASE WHEN ppv.next_date_5 > CURRENT_DATE THEN ppv.next_date_5 END AS d5,
      CASE WHEN ppv.next_date_6 > CURRENT_DATE THEN ppv.next_quantity_6 END AS q6,
      CASE WHEN ppv.next_date_6 > CURRENT_DATE THEN ppv.next_date_6 END AS d6
    FROM public.produtos_padronizacao_variantes ppv
    JOIN public.supplier_products_raw spr ON spr.id = ppv.raw_id
    WHERE ppv.supplier_id = v_sid AND ppv.variant_id IS NOT NULL AND ppv.stock_quantity IS NOT NULL
      AND spr.stock_data IS NOT NULL AND spr.stock_data ? 'Quantity'
    ORDER BY ppv.variant_id, ppv.updated_at DESC
  ), upd AS (
    UPDATE public.product_variants pv
       SET stock_quantity = e.qty,
           next_quantity_1 = e.q1, next_date_1 = e.d1,
           next_quantity_2 = e.q2, next_date_2 = e.d2,
           next_quantity_3 = e.q3, next_date_3 = e.d3,
           next_quantity_4 = e.q4, next_date_4 = e.d4,
           next_quantity_5 = e.q5, next_date_5 = e.d5,
           next_quantity_6 = e.q6, next_date_6 = e.d6,
           last_sync_at = now()
      FROM e
     WHERE pv.id = e.variant_id AND pv.is_active = true
       AND (pv.stock_quantity IS DISTINCT FROM e.qty
          OR pv.next_quantity_1 IS DISTINCT FROM e.q1 OR pv.next_date_1 IS DISTINCT FROM e.d1
        OR pv.next_quantity_2 IS DISTINCT FROM e.q2 OR pv.next_date_2 IS DISTINCT FROM e.d2
        OR pv.next_quantity_3 IS DISTINCT FROM e.q3 OR pv.next_date_3 IS DISTINCT FROM e.d3
        OR pv.next_quantity_4 IS DISTINCT FROM e.q4 OR pv.next_date_4 IS DISTINCT FROM e.d4
        OR pv.next_quantity_5 IS DISTINCT FROM e.q5 OR pv.next_date_5 IS DISTINCT FROM e.d5
        OR pv.next_quantity_6 IS DISTINCT FROM e.q6 OR pv.next_date_6 IS DISTINCT FROM e.d6)
    RETURNING pv.product_id
  )
  SELECT count(*), array_agg(DISTINCT product_id) FILTER (WHERE product_id IS NOT NULL)
    INTO v_pv, v_pids
    FROM upd;

  -- PASSO 4a: color_swatches. Com app.bulk_import_mode o gatilho por variante nao roda; fn_rebuild_color_swatches
  -- RETORNA jsonb (PERFORM nao grava nada), entao o UPDATE explicito vale so para os produtos alterados no PASSO 3.
  IF v_pids IS NOT NULL THEN
    UPDATE public.products p
       SET color_swatches = s.sw
      FROM (SELECT x.id, public.fn_rebuild_color_swatches(x.id) AS sw FROM unnest(v_pids) AS x(id)) s
     WHERE p.id = s.id AND p.color_swatches IS DISTINCT FROM s.sw;
    GET DIAGNOSTICS v_swatches = ROW_COUNT;
  END IF;

  -- PASSO 4b: is_stockout dos produtos SPOT ativos (so corrige divergencia; nao desativa nem esconde produto).
  UPDATE public.products p
     SET is_stockout = (p.stock_quantity <= 0), updated_at = now()
   WHERE p.supplier_id = v_sid AND p.is_active = true
     AND p.is_stockout IS DISTINCT FROM (p.stock_quantity <= 0);
  GET DIAGNOSTICS v_fixed = ROW_COUNT;

  -- PASSO 4c: fecha o ciclo do Bronze (so o que estava pendente e tem estoque lido).
  UPDATE public.supplier_products_raw
     SET stock_status = 'processed'::public.supplier_raw_status, stock_processed_at = now()
   WHERE supplier_id = v_sid AND stock_data IS NOT NULL AND stock_data ? 'Quantity'
     AND stock_status IS DISTINCT FROM 'processed'::public.supplier_raw_status;
  GET DIAGNOSTICS v_closed = ROW_COUNT;

  PERFORM set_config('app.bulk_import_mode', COALESCE(v_prev_bulk, ''), true);

  RETURN jsonb_build_object(
    'prata_updated', v_prata,
    'vss_updated', v_vss,
    'variants_updated', v_pv,
    'swatches_rebuilt', v_swatches,
    'stockout_corrected', v_fixed,
    'bronze_closed', v_closed,
    'prata_sem_variant_id', v_sem_vinculo,
    'source', 'bronze_spot_via_prata',
    'guard_pv', 'datas_passadas_NAO_propagadas_ao_ouro',
    'synced_at', now()
  );
END;
$fn$;

-- 5. Coleta horaria (harvest)
CREATE OR REPLACE FUNCTION public.fn_spot_stock_collect_harvest()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'net', 'vault', 'pg_temp'
AS $fn$
DECLARE
  rec            record;
  v_sc           int;
  v_body         text;
  v_token        text;
  v_payload      jsonb;
  v_items        int;
  v_req          bigint;
  v_import       jsonb;
  v_sync         jsonb;
  v_auth_ok      int := 0;
  v_auth_err     int := 0;
  v_stocks_ok    int := 0;
  v_stocks_err   int := 0;
  v_wait         int := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('fn_spot_stock_collect_harvest')::bigint) THEN
    RETURN jsonb_build_object('skipped', 'lock_ocupado', 'at', now());
  END IF;

  -- ── Fase 1: respostas de autenticacao pendentes ──
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'auth' AND l.status = 'pending'
      AND l.started_at > now() - interval '60 minutes'
    ORDER BY l.id
    LIMIT 5
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_token := NULL;
    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        v_token   := v_payload->>'Token';
      EXCEPTION WHEN OTHERS THEN
        v_token := NULL;
      END;
    END IF;

    IF v_token IS NULL OR length(v_token) < 8 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          error_message = 'autenticacao recusada: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_auth_err := v_auth_err + 1;
      CONTINUE;
    END IF;

    UPDATE public.spot_stock_collect_log
    SET status = 'ok', finished_at = now(), http_status = v_sc,
        bytes_received = length(v_body)
    WHERE id = rec.log_id;
    v_auth_ok := v_auth_ok + 1;

    -- Leitura de estoque com o token de sessao
    SELECT net.http_get(
      url                  := 'https://ws.spotgifts.com.br/api/v1SSL/stocks?token=' || v_token || '&lang=PT',
      timeout_milliseconds := 60000
    ) INTO v_req;

    INSERT INTO public.spot_stock_collect_log (phase, status, net_request_id)
    VALUES ('stocks', 'pending', v_req);
  END LOOP;

  -- ── Fase 2: respostas de estoque pendentes ──
  -- CAUSA RAIZ do estoque parado desde 05/12: o pedido de estoque e emitido no harvest anterior (cron 324 roda so as :25),
  -- entao a resposta tem ~60 min e ficava fora da janela de 60 min (e o UPDATE final a marcava 'timeout').
  -- Janela de 150 min so para 'stocks'; a Fase 1 (auth emite as :05 e le as :25) continua em 60 min.
  FOR rec IN
    SELECT l.id AS log_id, l.net_request_id
    FROM public.spot_stock_collect_log l
    WHERE l.phase = 'stocks' AND l.status = 'pending'
      AND l.started_at > now() - interval '150 minutes'
    ORDER BY l.id
    LIMIT 3
  LOOP
    SELECT status_code, content
    INTO v_sc, v_body
    FROM net._http_response
    WHERE id = rec.net_request_id;

    IF NOT FOUND THEN
      v_wait := v_wait + 1;
      CONTINUE;
    END IF;

    v_payload := NULL;
    v_items   := 0;

    IF v_sc = 200 AND v_body IS NOT NULL THEN
      BEGIN
        v_payload := v_body::jsonb;
        IF jsonb_typeof(v_payload->'Stocks') = 'array' THEN
          v_items := jsonb_array_length(v_payload->'Stocks');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_payload := NULL;
      END;
    END IF;

    IF v_payload IS NULL OR v_items = 0 THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')),
          items_count = v_items,
          error_message = 'payload de estoque invalido: HTTP ' || COALESCE(v_sc::text, '?')
                          || ' ' || left(COALESCE(v_body, ''), 200)
      WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
      CONTINUE;
    END IF;

    -- Importacao real (Opcao A, Bronze -> Prata -> Ouro): 1) grava o payload em supplier_products_raw.stock_data;
    -- 2) fn_spot_stock_fast_sync propaga Bronze -> Prata -> Ouro. Nada grava no Ouro a partir do payload cru:
    -- assim o fast_sync nunca rele um stock_data mais velho que o estoque recem-importado.
    -- Bloco com EXCEPTION: falha na gravacao do Bronze desfaz so a importacao (subtransacao),
    -- grava o erro na linha do log e deixa o ciclo seguir, em vez de abortar o harvest inteiro.
    BEGIN
      v_import := public.fn_spot_ingest_stocks_to_bronze(v_payload->'Stocks');

      UPDATE public.spot_stock_collect_log
      SET status = 'ok', finished_at = now(), http_status = v_sc,
          bytes_received = length(v_body), items_count = v_items,
          import_result = v_import
      WHERE id = rec.log_id;

      -- Fecha a cadeia: apos gravar o Bronze, propaga Bronze -> Prata -> Ouro sem esperar o cron.
      BEGIN
        v_sync := public.fn_spot_stock_fast_sync();
        UPDATE public.spot_stock_collect_log
        SET import_result = v_import || jsonb_build_object('sync', v_sync)
        WHERE id = rec.log_id;
      EXCEPTION WHEN OTHERS THEN
        INSERT INTO public.spot_stock_collect_log (phase, status, finished_at, error_message)
        VALUES ('import', 'error', now(), 'fn_spot_stock_fast_sync: ' || SQLERRM);
      END;

      v_stocks_ok := v_stocks_ok + 1;
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.spot_stock_collect_log
      SET status = 'error', finished_at = now(), http_status = v_sc,
          bytes_received = length(COALESCE(v_body, '')), items_count = v_items,
          error_message = 'importacao falhou (' || SQLSTATE || '): ' || left(SQLERRM, 500)
      WHERE id = rec.log_id;
      v_stocks_err := v_stocks_err + 1;
    END;
  END LOOP;

  -- Respostas antigas de servidor ficam marcadas para nao travar a fila
  UPDATE public.spot_stock_collect_log
  SET status = 'error', finished_at = now(),
      error_message = COALESCE(error_message, 'sem resposta do pg_net (timeout)')
  WHERE status = 'pending'
    AND ((phase = 'stocks' AND started_at < now() - interval '150 minutes')
      OR (phase <> 'stocks' AND started_at < now() - interval '60 minutes'));

  RETURN jsonb_build_object(
    'auth_ok', v_auth_ok,
    'auth_err', v_auth_err,
    'stocks_ok', v_stocks_ok,
    'stocks_err', v_stocks_err,
    'waiting', v_wait,
    'at', now()
  );
END;
$fn$;

-- 6. Compatibilidade
-- Compatibilidade: quem ainda chama fn_import_stock_from_spot (n8n, scripts) passa pelo mesmo caminho do harvest:
-- Bronze (stock_data) -> Prata -> Ouro. Nao grava mais direto em variant_supplier_sources/product_variants e nao
-- depende de organization_id: o vinculo do Ouro vem da Prata (variant_id), nao de SKU solto.
CREATE OR REPLACE FUNCTION public.fn_import_stock_from_spot(p_stocks jsonb)
RETURNS TABLE(total_processed integer, total_updated integer, total_created integer, total_skipped integer, total_errors integer, details jsonb)
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $fn$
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
$fn$;

-- ACL: funcoes internas, so postgres e service_role executam.
DO $acl$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.fn_spot_safe_date(text)',
    'public.fn_spot_ingest_stocks_to_bronze(jsonb)',
    'public.fn_spot_stock_fast_sync()',
    'public.fn_spot_stock_collect_harvest()',
    'public.fn_import_stock_from_spot(jsonb)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', f);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM authenticated', f);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO postgres', f);
  END LOOP;
END
$acl$;
