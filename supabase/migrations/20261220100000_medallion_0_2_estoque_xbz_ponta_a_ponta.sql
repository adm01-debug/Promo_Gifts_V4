-- Rollback: supabase/rollbacks/20261220100000_rollback.sql
--
-- Bloco 0.2 do plano Medallion (opção A) — estoque XBZ ponta a ponta: Bronze -> Prata -> Ouro.
--
-- CAUSA (lida no código vivo de produção em 10/12/2026, somente leitura, funcoes.json do coordenador):
--   * fn_xbz_stock_fast_sync_v3 (cron xbz-stock-sync, minuto 53) lê raw_data->>'QuantidadeDisponivel', resíduo
--     estático, e sobrescreve variant_supplier_sources.quantity / product_variants.stock_quantity a cada hora.
--     O estoque real chega em supplier_products_raw.stock_data->>'Quantity'.
--   * fn_standardize_variant (bloco XBZ, linha 111 da versão viva) também lê QuantidadeDisponivel: qualquer
--     mudança de produto XBZ faz a Prata devolver o valor velho.
--   * O recibo 20261205150000 (xbz_stock_fast_sync_quantity_field) consta "aplicado", mas o corpo vivo da função
--     (md5 5fc80d47...) ainda lê QuantidadeDisponivel: a correção daquele arquivo nunca esteve em produção.
--
-- O QUE FAZ:
--   1. Trava de deriva: aborta se fn_xbz_stock_fast_sync_v3, fn_standardize_variant ou fn_rebuild_color_swatches
--      em produção forem diferentes da versão viva usada como base (md5 de pg_get_functiondef).
--   2. DDL: stock_synced_at em produtos_padronizacao_variantes e variant_supplier_sources (ADD COLUMN IF NOT
--      EXISTS) + índice parcial (variant_id, stock_synced_at DESC), sem CONCURRENTLY (a aplicação usa psql -1).
--   3. fn_xbz_stock_fast_sync_v3 reescrita em 4 passos set-based (mesma assinatura, mesmo cron):
--        1 Bronze stock_data.Quantity -> Prata (nunca zera: Quantity ausente/null/não numérico fica de fora);
--        2 Prata -> Ouro variant_supplier_sources (variante ativa; custo só com COALESCE);
--        3 Prata -> Ouro product_variants (variante ativa; só linhas que mudam);
--        4 fecha supplier_products_raw.stock_status='processed' carimbando stock_synced_at e stock_processed_at
--          (mesma convenção de fn_import_stock_xbz; o stock_synced_at da XBZ estava parado em 2026-06-10; só as
--          linhas que estavam pendentes são carimbadas) e refaz products.color_swatches só dos produtos
--          alterados (UPDATE ... = fn_rebuild_color_swatches(id); PERFORM seria no-op, a função retorna jsonb).
--   4. fn_standardize_variant (bloco XBZ): v_stock lê stock_data.Quantity, depois QtdDisponivel/QtdDisponivelExibicao
--      (maior dos dois, pt-BR), depois QuantidadeDisponivel. Resto da função idêntico ao vivo.
--
-- Escopo: não mexe em ACL (a revogação de anon/authenticated em fn_standardize_variant é o Bloco 0.4), nem em
-- cor (Bloco 0.3), nem em SPOT (Bloco 0.1). Nenhuma linha de produto é apagada.
-- Versão do statement_timeout: 300s (o plano dizia 120s). Medido em Postgres descartável: 9.000 variantes /
-- 3.000 produtos mudando de uma vez levaram 13 s; produção tem mais gatilhos e carga, então a primeira
-- execução (que drena a divergência acumulada) ganha folga. O cron (fn_cron_safe_run) já limita em 880 s.

-- ── trava de deriva ────────────────────────────────────────────────────────
-- Aceita a base viva (esperado) ou o resultado desta própria migration (2ª aplicação = nenhuma mudança).
DO $deriva$
DECLARE
  v_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef('public.fn_xbz_stock_fast_sync_v3(uuid)'::regprocedure)) INTO v_md5;
  IF v_md5 NOT IN ('5fc80d474717e28ea7c03973c92ca457', '17cbe13b24aa71fdabb8d000739e9842') THEN
    RAISE EXCEPTION 'deriva: fn_xbz_stock_fast_sync_v3 em producao difere da base usada (esperado 5fc80d474717e28ea7c03973c92ca457, veio %)', v_md5;
  END IF;
  SELECT md5(pg_get_functiondef('public.fn_standardize_variant(uuid)'::regprocedure)) INTO v_md5;
  IF v_md5 NOT IN ('1ab6c8325147ed9b7ce5163e0d3ccf77', '739f3540a84ae2bf924c421f77b4d2d4') THEN
    RAISE EXCEPTION 'deriva: fn_standardize_variant em producao difere da base usada (esperado 1ab6c8325147ed9b7ce5163e0d3ccf77, veio %)', v_md5;
  END IF;
  SELECT md5(pg_get_functiondef('public.fn_rebuild_color_swatches(uuid)'::regprocedure)) INTO v_md5;
  IF v_md5 IS DISTINCT FROM '804c9a2a5c53748e8056906290418857' THEN
    RAISE EXCEPTION 'deriva: fn_rebuild_color_swatches em producao difere da base usada (esperado 804c9a2a5c53748e8056906290418857, veio %)', v_md5;
  END IF;
END
$deriva$;

-- ── DDL: carimbo de estoque na Prata e no Ouro ─────────────────────────────
ALTER TABLE public.produtos_padronizacao_variantes ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;
ALTER TABLE public.variant_supplier_sources        ADD COLUMN IF NOT EXISTS stock_synced_at timestamptz;
COMMENT ON COLUMN public.produtos_padronizacao_variantes.stock_synced_at IS
  'Quando o estoque desta variante foi gravado na Prata a partir do Bronze (fn_xbz_stock_fast_sync_v3). Só avança quando o valor muda.';
COMMENT ON COLUMN public.variant_supplier_sources.stock_synced_at IS
  'Quando o estoque desta fonte foi gravado a partir da Prata (fn_xbz_stock_fast_sync_v3). Só avança quando o valor muda.';
CREATE INDEX IF NOT EXISTS idx_padvar_variant_stock_synced
  ON public.produtos_padronizacao_variantes (variant_id, stock_synced_at DESC) WHERE stock_synced_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_vss_variant_stock_synced
  ON public.variant_supplier_sources (variant_id, stock_synced_at DESC) WHERE stock_synced_at IS NOT NULL;

-- ── fn_xbz_stock_fast_sync_v3: Bronze -> Prata -> Ouro ─────────────────────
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

COMMENT ON FUNCTION public.fn_xbz_stock_fast_sync_v3(uuid) IS
  'Estoque XBZ horario (cron xbz-stock-sync), opcao A: Bronze stock_data.Quantity -> Prata (produtos_padronizacao_variantes) -> Ouro (variant_supplier_sources e product_variants), set-based, so linhas que mudam; fecha stock_status no Bronze e refaz color_swatches dos produtos alterados. Quantity ausente/null nunca zera estoque; variante inativa nao recebe estoque.';

-- EXECUTE só para service_role/postgres (função interna, SECURITY DEFINER). Em produção a ACL já é essa.
REVOKE ALL ON FUNCTION public.fn_xbz_stock_fast_sync_v3(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_xbz_stock_fast_sync_v3(uuid) TO service_role;

-- ── fn_standardize_variant: bloco XBZ lê o estoque do Bronze (única linha alterada: v_stock) ──
CREATE OR REPLACE FUNCTION public.fn_standardize_variant(p_raw_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r             public.supplier_products_raw%ROWTYPE;
  v_parent      text; v_code text; v_apiid text; v_cname text; v_chex text;
  v_col         RECORD;
  v_sku         text; v_supplier_sku text; v_stock integer; v_cost numeric; v_var_id uuid;
  v_fname       text; v_fcode text; v_fhex text; v_canonical_id uuid;
  v_cp1 numeric; v_cp2 numeric; v_cp3 numeric; v_cp4 numeric; v_cp5 numeric;
  v_mq1 int;    v_mq2 int;    v_mq3 int;    v_mq4 int;    v_mq5 int;
  v_nq1 int;    v_nq2 int;    v_nq3 int;
  v_nd1 date;   v_nd2 date;   v_nd3 date;
  v_mult        int;
  v_thumb       text;
  v_images      jsonb;
  v_videos      jsonb;
  v_cap_ml      int;
  -- M1/M2 2026-06-11: tamanho têxtil canônico + dimensões por SKU
  v_size_code   text;
  v_slen        numeric;
  v_swid        numeric;
  v_SPOT        uuid := 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0';
  v_XBZ         uuid := 'd6718a29-e954-4c1b-bd84-03ea24884900';
  v_ASIA        uuid := 'd2734e23-d633-4819-bb15-e51aa44e2118';
  v_SM          uuid := '841cd690-210a-422a-908c-7676828db272';
  m             RECORD; v_val text; v_tx text;
  v_pv_assigns  jsonb := '{}'::jsonb;
  v_vss_assigns jsonb := '{}'::jsonb;
BEGIN
  SELECT * INTO r FROM public.supplier_products_raw WHERE id = p_raw_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','raw_nao_encontrado'); END IF;
  v_parent := public.fn_derive_parent_ref(r.supplier_id, r.supplier_reference, r.raw_data);

  IF r.supplier_id = v_SPOT THEN
    -- M1 2026-06-11: removidos length_cm/width_cm da exclusão (mappings repontuados
    -- para size_length_cm/size_width_cm e reativados). size_id segue excluído
    -- (catálogo variation_values não-canônico; size_code texto é o padrão).
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SPOT AND sfm.target_table IN('product_variants','variant_supplier_sources')
               AND sfm.is_active=TRUE AND sfm.target_field NOT IN('color_id','size_id','web_sku')
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SPOT);
      EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_supplier_sku:=v_pv_assigns->>'supplier_sku'; v_code:=v_pv_assigns->>'color_code';
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'ColorDesc1');
    v_chex:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_hex'),''),r.raw_data->>'ColorHex1');
    v_thumb:=COALESCE(v_pv_assigns->>'selected_thumbnail',v_vss_assigns->>'supplier_thumbnail');
    v_sku:=r.supplier_reference;
    BEGIN v_images:=COALESCE(CASE WHEN v_pv_assigns?'images' THEN(v_pv_assigns->>'images')::jsonb END,CASE WHEN v_vss_assigns?'supplier_images' THEN(v_vss_assigns->>'supplier_images')::jsonb END,'[]'::jsonb); EXCEPTION WHEN OTHERS THEN v_images:='[]'::jsonb; END;
    BEGIN v_videos:=CASE WHEN v_vss_assigns?'supplier_videos' THEN(v_vss_assigns->>'supplier_videos')::jsonb END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_stock:=public.fn_safe_int(COALESCE(v_vss_assigns->>'quantity',v_vss_assigns->>'stock_main_warehouse',r.stock_data->>'Quantity',r.raw_data->>'StockQuantity'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',r.raw_data->>'Price1'));
    v_cp1:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price_1',r.raw_data->>'Price1'));
    v_cp2:=public.fn_safe_num(v_vss_assigns->>'cost_price_2'); v_cp3:=public.fn_safe_num(v_vss_assigns->>'cost_price_3');
    v_cp4:=public.fn_safe_num(v_vss_assigns->>'cost_price_4'); v_cp5:=public.fn_safe_num(v_vss_assigns->>'cost_price_5');
    v_mq1:=public.fn_safe_int(v_vss_assigns->>'min_qty_1'); v_mq2:=public.fn_safe_int(v_vss_assigns->>'min_qty_2');
    v_mq3:=public.fn_safe_int(v_vss_assigns->>'min_qty_3'); v_mq4:=public.fn_safe_int(v_vss_assigns->>'min_qty_4'); v_mq5:=public.fn_safe_int(v_vss_assigns->>'min_qty_5');
    v_mult:=public.fn_safe_int(COALESCE(v_vss_assigns->>'sale_multiplier',r.raw_data->>'Multiplier'));
    v_nq1:=public.fn_safe_int(v_vss_assigns->>'next_quantity_1'); v_nq2:=public.fn_safe_int(v_vss_assigns->>'next_quantity_2'); v_nq3:=public.fn_safe_int(v_vss_assigns->>'next_quantity_3');
    v_nd1:=CASE WHEN v_vss_assigns->>'next_date_1'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_1',10)::date END;
    v_nd2:=CASE WHEN v_vss_assigns->>'next_date_2'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_2',10)::date END;
    v_nd3:=CASE WHEN v_vss_assigns->>'next_date_3'~'^\d{4}-\d{2}-\d{2}' THEN LEFT(v_vss_assigns->>'next_date_3',10)::date END;
    -- M1/M2 2026-06-11: tamanho + dims têxteis + capacity (mapping ativo era descartado)
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(public.fn_safe_int(v_pv_assigns->>'capacity_ml'),
                       public.fn_parse_capacity_ml(NULLIF(TRIM(r.raw_data->>'Capacity'),'')));

  ELSIF r.supplier_id = v_SM THEN
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=v_SM AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,v_SM); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=public.fn_extract_color_from_title(r.raw_data->>'titulo');
    v_chex:=(SELECT split_part(item,'|',2) FROM unnest(string_to_array(r.raw_data->>'produtos_similares',';')) item WHERE split_part(item,'|',1)=r.supplier_reference AND split_part(item,'|',2)~*'^#[0-9a-f]{6}$' LIMIT 1);
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),r.supplier_reference);
    v_sku:=r.supplier_reference;
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp1:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_1',r.raw_data->>'preco_sem_gravacao_sem_impostos'));
    v_cp2:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_2',r.raw_data->>'preco_com_gravacao_sem_impostos'));
    v_cp3:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_3',r.raw_data->>'preco_sem_gravacao_com_impostos'));
    v_cp4:=public.fn_safe_num(COALESCE(v_pv_assigns->>'cost_price_4',r.raw_data->>'preco_com_gravacao_com_impostos'));
    v_mq1:=public.fn_safe_int(COALESCE(v_pv_assigns->>'min_qty_1',r.raw_data->>'quantidade_minima_sugerida'));
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',r.raw_data->>'url_foto')),'');
    BEGIN v_images:=CASE WHEN v_pv_assigns?'supplier_images' THEN(v_pv_assigns->>'supplier_images')::jsonb ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');

  ELSIF r.supplier_id = v_XBZ THEN
    v_apiid        := r.raw_data->>'CorWebPrincipalId';
    v_cname        := r.raw_data->>'CorWebPrincipal';
    v_supplier_sku := r.raw_data->>'CodigoComposto';
    -- ESTOQUE (Bloco 0.2, opção A): Bronze 'stock_data.Quantity' manda; depois a API v6 (QtdDisponivel e
    -- QtdDisponivelExibicao, em pt-BR '8.044': o MAIOR dos dois, porque a API já devolveu QtdDisponivel=0 com
    -- Exibicao='8.044'); por último o campo antigo QuantidadeDisponivel. Quantity JSON null/vazio cai no próximo.
    v_stock        := GREATEST(0,COALESCE(
                        public.fn_safe_int(NULLIF(r.stock_data->>'Quantity','')),
                        GREATEST(public.fn_safe_int(NULLIF(r.raw_data->>'QtdDisponivel','')),
                                 public.fn_safe_int(NULLIF(replace(r.raw_data->>'QtdDisponivelExibicao','.',''),''))),
                        public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),
                        0));
    v_cost         := public.fn_safe_num(r.raw_data->>'PrecoVenda');
    v_sku          := 'XBZ-'||r.supplier_reference;
    v_mult         := CASE WHEN public.fn_safe_int(r.raw_data->>'Multiplos')>0 THEN public.fn_safe_int(r.raw_data->>'Multiplos') ELSE NULL END;
    v_mq1          := CASE WHEN public.fn_safe_int(r.raw_data->>'VendaMinima')>0 THEN public.fn_safe_int(r.raw_data->>'VendaMinima') ELSE NULL END;
    v_cap_ml := CASE
        WHEN r.raw_data->>'Nome' IS NOT NULL
         AND r.raw_data->>'Nome' !~* '(127v|220v|led|lampada|lâmpada|pisca)'
        THEN public.extract_capacity_ml(r.raw_data->>'Nome')
        ELSE NULL
    END;
    v_thumb := CASE
        WHEN r.raw_data->>'ImageLink' LIKE 'https://%' OR r.raw_data->>'ImageLink' LIKE 'http://%' THEN r.raw_data->>'ImageLink'
        WHEN r.raw_data->>'ImageLink' LIKE 'hhttps://%' THEN SUBSTRING(r.raw_data->>'ImageLink' FROM 2)
        WHEN r.raw_data->>'ImageLink' LIKE 'htt%brindes.com.br%' THEN 'https://cdn.xbzbrindes.com.br'||SUBSTRING(r.raw_data->>'ImageLink' FROM POSITION('brindes.com.br' IN r.raw_data->>'ImageLink')+14)
        ELSE NULL END;
    BEGIN v_images:=CASE WHEN r.site_data->'imagens' IS NOT NULL AND jsonb_array_length(r.site_data->'imagens')>0 THEN r.site_data->'imagens' ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_images:=NULL; END;
    BEGIN v_videos:=CASE WHEN (r.site_data->'video'->>'indicador')::boolean=true AND r.site_data->'video'->>'embed_id' IS NOT NULL
        THEN jsonb_build_array(jsonb_build_object('embed_id',r.site_data->'video'->>'embed_id','embed_url',r.site_data->'video'->>'embed_url','watch_url',r.site_data->'video'->>'watch_url','plataforma','youtube','indicador',true))
        ELSE NULL END; EXCEPTION WHEN OTHERS THEN v_videos:=NULL; END;
    v_nd1:=CASE WHEN r.raw_data->>'ReposicaoDataPrevista' IS NOT NULL AND LEFT(r.raw_data->>'ReposicaoDataPrevista',4)!='0001' THEN LEFT(r.raw_data->>'ReposicaoDataPrevista',10)::date ELSE NULL END;
    v_nq1:=CASE WHEN r.raw_data->>'QuantidadeDisponivelEstoquePrincipal' IS NOT NULL AND GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0))>GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0)) THEN GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivel'),0)-GREATEST(0,COALESCE(public.fn_safe_int(r.raw_data->>'QuantidadeDisponivelEstoquePrincipal'),0))) ELSE NULL END;

  ELSIF r.supplier_id = v_ASIA THEN
    v_cname:=r.raw_data->>'var_cor_nome'; v_chex:=r.raw_data->>'var_cor_hex';
    v_supplier_sku:=COALESCE(r.raw_data->>'var_referencia',r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(r.stock_data->>'qtd_estoque',r.raw_data->>'var_estoque'));
    v_cost:=public.fn_safe_num(r.raw_data->>'preco'); v_sku:='ASIA-'||r.supplier_reference;
    v_nd1:=CASE WHEN COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data')~'^\d{4}-\d{2}-\d{2}' THEN LEFT(COALESCE(r.stock_data->'previsao_entrega'->0->>'data',r.raw_data->'previsao_entrega'->0->>'data'),10)::date END;
    v_nq1:=public.fn_safe_int(COALESCE(r.stock_data->'previsao_entrega'->0->>'quantidade',r.raw_data->'previsao_entrega'->0->>'quantidade'));
  ELSE
    -- DE-PARA genérico (2026-06-11, Fase 6): fornecedores sem branch dedicado
    -- leem supplier_field_mappings (product_variants/VSS) como SPOT/SM,
    -- com fallback nas chaves convencionais do feed.
    FOR m IN SELECT sfm.source_field,sfm.target_field,sfm.target_table,sfm.transform_type,sfm.transform_config,sfm.source_unit,sfm.target_unit
             FROM public.supplier_field_mappings sfm
             WHERE sfm.supplier_id=r.supplier_id AND sfm.target_table IN('product_variants','variant_supplier_sources') AND sfm.is_active=TRUE
             ORDER BY sfm.target_table,sfm.priority NULLS LAST LOOP
      v_val:=CASE WHEN m.transform_config->>'source_blob'='stock_data' THEN r.stock_data->>m.source_field ELSE r.raw_data->>m.source_field END;
      CONTINUE WHEN v_val IS NULL OR TRIM(v_val)='';
      BEGIN v_tx:=public.fn_apply_transform(v_val,m.transform_type,m.transform_config,m.source_unit,m.target_unit,r.supplier_id); EXCEPTION WHEN OTHERS THEN v_tx:=v_val; END;
      CONTINUE WHEN v_tx IS NULL;
      IF m.target_table='product_variants' THEN v_pv_assigns:=v_pv_assigns||jsonb_build_object(m.target_field,v_tx);
      ELSE v_vss_assigns:=v_vss_assigns||jsonb_build_object(m.target_field,v_tx); END IF;
    END LOOP;
    v_cname:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'color_name'),''),r.raw_data->>'cor');
    v_chex:=NULLIF(TRIM(v_pv_assigns->>'color_hex'),'');
    v_supplier_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'supplier_sku'),''),NULLIF(TRIM(r.raw_data->>'sku_fornecedor'),''),r.supplier_reference);
    v_sku:=COALESCE(NULLIF(TRIM(v_pv_assigns->>'sku'),''),r.supplier_reference);
    v_stock:=public.fn_safe_int(COALESCE(v_pv_assigns->>'stock_quantity',v_vss_assigns->>'quantity',r.raw_data->>'estoque'));
    v_cost:=public.fn_safe_num(COALESCE(v_vss_assigns->>'cost_price',v_pv_assigns->>'cost_price',r.raw_data->>'preco_custo',r.raw_data->>'preco_base',r.raw_data->>'preco'));
    v_cp1:=v_cost;
    v_thumb:=NULLIF(TRIM(COALESCE(v_pv_assigns->>'supplier_thumbnail',v_vss_assigns->>'supplier_thumbnail',r.raw_data->>'imagem_principal',r.raw_data->>'url_foto')),'');
    -- M2 2026-06-11: fornecedores genéricos também herdam size via de-para
    v_size_code:=NULLIF(TRIM(v_pv_assigns->>'size_code'),'');
    v_slen:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_length_cm',',','.'));
    v_swid:=public.fn_safe_num(REPLACE(v_pv_assigns->>'size_width_cm',',','.'));
    v_cap_ml:=COALESCE(v_cap_ml,public.fn_safe_int(v_pv_assigns->>'capacity_ml'));
  END IF;

  -- CLAMPS universais (2026-06-11, achados #5/#6 da simulação):
  -- estoque negativo não existe no domínio; custo fora de (0, 999999.9999]
  -- (teto do VSS numeric(10,4)) é lixo de feed e não entra na Silver.
  v_stock := GREATEST(0, v_stock);
  IF v_cost  IS NOT NULL AND (v_cost  < 0 OR v_cost  > 999999.9999) THEN v_cost  := NULL; END IF;
  IF v_cp1   IS NOT NULL AND (v_cp1   < 0 OR v_cp1   > 999999.9999) THEN v_cp1   := NULL; END IF;
  IF v_cp2   IS NOT NULL AND (v_cp2   < 0 OR v_cp2   > 999999.9999) THEN v_cp2   := NULL; END IF;
  IF v_cp3   IS NOT NULL AND (v_cp3   < 0 OR v_cp3   > 999999.9999) THEN v_cp3   := NULL; END IF;
  IF v_cp4   IS NOT NULL AND (v_cp4   < 0 OR v_cp4   > 999999.9999) THEN v_cp4   := NULL; END IF;
  IF v_cp5   IS NOT NULL AND (v_cp5   < 0 OR v_cp5   > 999999.9999) THEN v_cp5   := NULL; END IF;
  -- CLAMPS M1/M2 (2026-06-11, simulação 54 casos adversariais):
  -- dims têxteis fora de (0, 300] cm e capacidade fora de (0, 100000] mL são lixo de feed.
  IF v_slen IS NOT NULL AND (v_slen <= 0 OR v_slen > 300) THEN v_slen := NULL; END IF;
  IF v_swid IS NOT NULL AND (v_swid <= 0 OR v_swid > 300) THEN v_swid := NULL; END IF;
  IF v_cap_ml IS NOT NULL AND (v_cap_ml <= 0 OR v_cap_ml > 100000) THEN v_cap_ml := NULL; END IF;
  IF v_size_code IS NOT NULL AND length(v_size_code) > 10 THEN v_size_code := NULL; END IF;

  SELECT * INTO v_col FROM public.fn_match_supplier_color(r.supplier_id,v_code,v_apiid,v_cname,v_chex);
  -- FIX 2026-06-11: as 3 atribuições abaixo estavam na MESMA linha de um
  -- comentário `--` (patch 2026-06-09) e nunca executavam; color_code e
  -- color_hex saíam NULL. Agora em linhas próprias.
  v_fname:=public.fn_normalize_product_name(COALESCE(v_col.color_name,v_cname));
  v_fcode:=COALESCE(v_col.color_code,v_code);
  v_fhex:=COALESCE(v_col.color_hex,v_chex);
  -- SPOT CANONICAL CODE GUARD (pipeline-proof 2026-06-09):
  -- Preserva código 3-dígitos da API quando fn_match_supplier_color
  -- retorna código legado 2-dígitos via fallback de nome.
  IF r.supplier_id = v_SPOT AND v_code IS NOT NULL
     AND length(v_code) = 3 AND COALESCE(length(v_fcode), 0) < 3 THEN
    v_fcode := v_code;
  END IF;
  v_canonical_id:=public.fn_match_canonical_color(v_fname,v_fhex);

  INSERT INTO public.produtos_padronizacao_variantes AS pv (
    raw_id,supplier_id,parent_reference,variant_reference,sku,supplier_sku,color_name,color_code,color_hex,color_id,
    stock_quantity,cost_price,is_active,status,capacity_ml,
    cost_price_1,cost_price_2,cost_price_3,cost_price_4,cost_price_5,
    min_qty_1,min_qty_2,min_qty_3,min_qty_4,min_qty_5,
    next_quantity_1,next_quantity_2,next_quantity_3,next_date_1,next_date_2,next_date_3,
    sale_multiplier,supplier_thumbnail,supplier_images,supplier_videos,
    size_code,size_length_cm,size_width_cm
  ) VALUES (
    r.id,r.supplier_id,v_parent,r.supplier_reference,v_sku,v_supplier_sku,v_fname,v_fcode,v_fhex,v_canonical_id,
    v_stock,v_cost,true,'standardized'::public.produtos_padronizacao_status,v_cap_ml,
    v_cp1,v_cp2,v_cp3,v_cp4,v_cp5,
    v_mq1,v_mq2,v_mq3,v_mq4,v_mq5,
    v_nq1,v_nq2,v_nq3,v_nd1,v_nd2,v_nd3,
    v_mult,v_thumb,v_images,v_videos,
    v_size_code,v_slen,v_swid
  )
  ON CONFLICT (supplier_id,variant_reference) DO UPDATE SET
    raw_id=EXCLUDED.raw_id,parent_reference=EXCLUDED.parent_reference,sku=EXCLUDED.sku,supplier_sku=EXCLUDED.supplier_sku,
    color_name=EXCLUDED.color_name,color_code=EXCLUDED.color_code,color_hex=EXCLUDED.color_hex,
    color_id=COALESCE(EXCLUDED.color_id,pv.color_id),
    stock_quantity=EXCLUDED.stock_quantity,cost_price=EXCLUDED.cost_price,is_active=EXCLUDED.is_active,status=EXCLUDED.status,
    capacity_ml=COALESCE(EXCLUDED.capacity_ml, pv.capacity_ml),
    cost_price_1=EXCLUDED.cost_price_1,cost_price_2=EXCLUDED.cost_price_2,cost_price_3=EXCLUDED.cost_price_3,
    cost_price_4=EXCLUDED.cost_price_4,cost_price_5=EXCLUDED.cost_price_5,
    min_qty_1=EXCLUDED.min_qty_1,min_qty_2=EXCLUDED.min_qty_2,min_qty_3=EXCLUDED.min_qty_3,
    min_qty_4=EXCLUDED.min_qty_4,min_qty_5=EXCLUDED.min_qty_5,
    next_quantity_1=EXCLUDED.next_quantity_1,next_quantity_2=EXCLUDED.next_quantity_2,next_quantity_3=EXCLUDED.next_quantity_3,
    next_date_1=EXCLUDED.next_date_1,next_date_2=EXCLUDED.next_date_2,next_date_3=EXCLUDED.next_date_3,
    sale_multiplier=EXCLUDED.sale_multiplier,
    supplier_thumbnail=EXCLUDED.supplier_thumbnail,supplier_images=EXCLUDED.supplier_images,supplier_videos=EXCLUDED.supplier_videos,
    size_code=COALESCE(EXCLUDED.size_code, pv.size_code),
    size_length_cm=COALESCE(EXCLUDED.size_length_cm, pv.size_length_cm),
    size_width_cm=COALESCE(EXCLUDED.size_width_cm, pv.size_width_cm),
    updated_at=now()
  RETURNING pv.id INTO v_var_id;

  RETURN jsonb_build_object(
    'success',true,'variante_id',v_var_id,'parent',v_parent,'cor',v_fname,
    'capacity_ml',v_cap_ml,'thumbnail',v_thumb IS NOT NULL,
    'images_count',CASE WHEN v_images IS NOT NULL THEN jsonb_array_length(v_images) ELSE 0 END,
    'has_video',v_videos IS NOT NULL,'cost_price',v_cost,'sale_multiplier',v_mult,'min_qty_1',v_mq1,
    'next_date_1',v_nd1,'next_quantity_1',v_nq1,
    'size_code',v_size_code,'size_length_cm',v_slen,'size_width_cm',v_swid
  );
END;
$function$;
