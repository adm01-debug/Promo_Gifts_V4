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
  IF v_md5 NOT IN ('71c1a961b681a1b00a5b34fd0e46ed58', 'b385d5edfbc04775a0b68363d5f4ea25') THEN
    RAISE EXCEPTION 'deriva: fn_promote_padronizacao vivo tem md5 % (esperado 71c1a961b681a1b00a5b34fd0e46ed58 antigo ou b385d5edfbc04775a0b68363d5f4ea25 cadeia)', v_md5;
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
CREATE OR REPLACE FUNCTION public.fn_promote_padronizacao(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_org    uuid;
  v_locked text[];
  v_is_new boolean := false;
  v_cat_id   uuid    := NULL;
  v_existing_cat uuid := NULL;
  v_min_qty  integer := NULL;
  v_display_name text;
  v_tec          text    := NULL;
  v_mat_ids      uuid[]  := NULL;
  v_mat_origem   text    := NULL;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'padronizacao_nao_encontrada', 'id', p_id);
  END IF;
  IF s.status <> 'standardized' THEN
    RETURN jsonb_build_object('success', false, 'error', 'status_invalido', 'status', s.status);
  END IF;

  PERFORM set_config('app.write_source',     'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true',     true);

  v_display_name := public.fn_display_product_name(s.name);

  -- Categoria: quem decide e a Prata. fn_padronizacao_decidir_categoria grava o destino, a origem
  -- (depara | humano | regra) e a data em produtos_padronizacao; a promocao so COPIA o que esta la.
  -- Roda ANTES de ler/criar o produto: as regras olham a categoria que o produto tem hoje (novo = sem).
  PERFORM public.fn_padronizacao_decidir_categoria(p_id);
  SELECT categoria_id INTO v_cat_id FROM public.produtos_padronizacao WHERE id = p_id;

  -- Tecnica de gravacao (F2.2): a Prata guarda o codigo Promo decidido (tecnicas_gravacao) e a origem
  -- (humano | depara | fornecedor); a promocao so COPIA. Sem codigo decidido, o texto do fornecedor segue
  -- como antes. Travado no produto continua valendo a regra do produto (abaixo).
  PERFORM public.fn_padronizacao_decidir_tecnica(p_id);
  SELECT tecnica_codigo INTO v_tec FROM public.produtos_padronizacao WHERE id = p_id;

  SELECT id, locked_fields, category_id INTO v_pid, v_locked, v_existing_cat
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  IF v_pid IS NULL THEN
    v_is_new := true;
    SELECT organization_id INTO v_org FROM public.suppliers WHERE id = s.supplier_id;
    INSERT INTO public.products (organization_id, supplier_id, supplier_reference, sku, name, is_active, product_type, category_id, padronizacao_id)
    VALUES (v_org, s.supplier_id, s.supplier_reference,
            COALESCE(s.supplier_reference, s.name),
            COALESCE(v_display_name, s.name, 'Produto ' || s.supplier_reference),
            true, 'product', 'c0000000-0000-0000-0000-000000000000', p_id)
    RETURNING id, locked_fields INTO v_pid, v_locked;
  END IF;

  v_locked := COALESCE(v_locked, '{}');

  -- Categoria travada no produto (escolha humana) nunca e sobrescrita: nao copia a da Prata.
  IF 'category_id' = ANY(v_locked) THEN
    v_cat_id := NULL;
  END IF;

  IF s.min_quantity IS NOT NULL THEN
    SELECT GREATEST(s.min_quantity, COALESCE(c.min_order_quantity, 1))
    INTO v_min_qty
    FROM public.categories c
    WHERE c.id = COALESCE(v_cat_id,
        (SELECT category_id FROM public.products WHERE id = v_pid));
    v_min_qty := COALESCE(v_min_qty, s.min_quantity);
  END IF;

  UPDATE public.products p SET
    sku                = COALESCE(p.sku, s.supplier_reference, s.name),
    name               = CASE WHEN 'name'               = ANY(v_locked) THEN p.name               ELSE COALESCE(v_display_name, s.name, p.name)           END,
    description        = CASE WHEN 'description'        = ANY(v_locked) THEN p.description        ELSE COALESCE(s.description,        p.description)        END,
    short_description  = CASE WHEN 'short_description'  = ANY(v_locked) THEN p.short_description  ELSE COALESCE(s.short_description,  p.short_description)  END,
    cost_price         = CASE WHEN 'cost_price'         = ANY(v_locked) THEN p.cost_price         ELSE COALESCE(NULLIF(s.cost_price,      0), p.cost_price)      END,
    suggested_price    = CASE WHEN 'suggested_price'    = ANY(v_locked) THEN p.suggested_price    ELSE COALESCE(NULLIF(s.suggested_price, 0), p.suggested_price) END,
    stock_quantity     = CASE WHEN 'stock_quantity'     = ANY(v_locked) THEN p.stock_quantity     ELSE COALESCE(s.stock_quantity,     p.stock_quantity)     END,
    min_quantity       = CASE WHEN 'min_quantity'       = ANY(v_locked) THEN p.min_quantity
                              WHEN v_min_qty IS NOT NULL                THEN v_min_qty
                              ELSE COALESCE(s.min_quantity, p.min_quantity)              END,
    primary_image_url  = CASE
      WHEN 'primary_image_url' = ANY(v_locked)        THEN p.primary_image_url
      WHEN p.primary_image_url LIKE '%imagedelivery%' THEN p.primary_image_url
      ELSE COALESCE(s.primary_image_url, p.primary_image_url)
    END,
    images             = CASE WHEN 'images'             = ANY(v_locked) THEN p.images             ELSE COALESCE(s.images,             p.images)             END,
    ncm_code           = CASE WHEN 'ncm_code'           = ANY(v_locked) THEN p.ncm_code           ELSE COALESCE(NULLIF(s.ncm_code,'00000000'), p.ncm_code)  END,
    weight_g           = CASE WHEN 'weight_g'           = ANY(v_locked) THEN p.weight_g           ELSE COALESCE(NULLIF(s.weight_g,   0), p.weight_g)   END,
    height_cm          = CASE WHEN 'height_cm'          = ANY(v_locked) THEN p.height_cm          ELSE COALESCE(NULLIF(s.height_cm,  0), p.height_cm)  END,
    width_cm           = CASE WHEN 'width_cm'           = ANY(v_locked) THEN p.width_cm           ELSE COALESCE(NULLIF(s.width_cm,   0), p.width_cm)   END,
    length_cm          = CASE WHEN 'length_cm'          = ANY(v_locked) THEN p.length_cm          ELSE COALESCE(NULLIF(s.length_cm,  0), p.length_cm)  END,
    circumference_cm   = CASE WHEN 'circumference_cm'   = ANY(v_locked) THEN p.circumference_cm   ELSE COALESCE(NULLIF(s.circumference_cm, 0), p.circumference_cm) END,
    diameter_cm        = CASE WHEN 'diameter_cm'        = ANY(v_locked) THEN p.diameter_cm        ELSE COALESCE(NULLIF(s.diameter_cm, 0), p.diameter_cm) END,
    dimensions_display = CASE WHEN 'dimensions_display' = ANY(v_locked) THEN p.dimensions_display ELSE COALESCE(s.dimensions_display, p.dimensions_display) END,
    box_length_cm      = CASE WHEN 'box_length_cm'      = ANY(v_locked) THEN p.box_length_cm      ELSE COALESCE(s.box_length_cm,      p.box_length_cm)      END,
    box_width_cm       = CASE WHEN 'box_width_cm'       = ANY(v_locked) THEN p.box_width_cm       ELSE COALESCE(s.box_width_cm,       p.box_width_cm)       END,
    box_height_cm      = CASE WHEN 'box_height_cm'      = ANY(v_locked) THEN p.box_height_cm      ELSE COALESCE(s.box_height_cm,      p.box_height_cm)      END,
    box_weight_kg      = CASE WHEN 'box_weight_kg'      = ANY(v_locked) THEN p.box_weight_kg      ELSE COALESCE(s.box_weight_kg,      p.box_weight_kg)      END,
    box_volume_cm3     = CASE WHEN 'box_volume_cm3'     = ANY(v_locked) THEN p.box_volume_cm3     ELSE COALESCE(s.box_volume_cm3,     p.box_volume_cm3)     END,
    box_quantity       = CASE WHEN 'box_quantity'       = ANY(v_locked) THEN p.box_quantity       ELSE COALESCE(s.box_quantity,       p.box_quantity)       END,
    box_inner_quantity = CASE WHEN 'box_inner_quantity' = ANY(v_locked) THEN p.box_inner_quantity ELSE COALESCE(s.box_inner_quantity, p.box_inner_quantity) END,
    brand              = CASE WHEN 'brand'              = ANY(v_locked) THEN p.brand              ELSE COALESCE(s.brand,              p.brand)              END,
    packing_type       = CASE WHEN 'packing_type'       = ANY(v_locked) THEN p.packing_type       ELSE COALESCE(s.packing_type,       p.packing_type)       END,
    repacking_type     = CASE WHEN 'repacking_type'     = ANY(v_locked) THEN p.repacking_type     ELSE COALESCE(s.repacking_type,     p.repacking_type)     END,
    capacities         = CASE WHEN 'capacities'         = ANY(v_locked) THEN p.capacities         ELSE COALESCE(s.capacities,         p.capacities)         END,
    capacity_ml        = CASE WHEN 'capacity_ml'        = ANY(v_locked) THEN p.capacity_ml        ELSE COALESCE(NULLIF(s.capacity_ml, 0), p.capacity_ml) END,
    ipi_rate           = CASE WHEN 'ipi_rate'           = ANY(v_locked) THEN p.ipi_rate           ELSE COALESCE(s.ipi_rate,           p.ipi_rate)           END,
    engraving_type     = CASE WHEN 'engraving_type'     = ANY(v_locked) THEN p.engraving_type     ELSE COALESCE(v_tec, s.engraving_type, p.engraving_type) END,
    colors             = CASE WHEN 'colors'             = ANY(v_locked) THEN p.colors             ELSE COALESCE(s.colors,             p.colors)             END,
    combined_sizes     = CASE WHEN 'combined_sizes'     = ANY(v_locked) THEN p.combined_sizes     ELSE COALESCE(s.combined_sizes,     p.combined_sizes)     END,
    box_image          = CASE WHEN 'box_image'          = ANY(v_locked) THEN p.box_image          ELSE COALESCE(s.box_image,          p.box_image)          END,
    is_textil          = CASE WHEN 'is_textil'          = ANY(v_locked) THEN p.is_textil          ELSE COALESCE(s.is_textil,          p.is_textil)          END,
    category_id        = CASE WHEN 'category_id'        = ANY(v_locked) THEN p.category_id        ELSE COALESCE(v_cat_id, v_existing_cat, p.category_id)     END,
    padronizacao_id    = p_id,
    updated_at         = now()
  WHERE p.id = v_pid;

  INSERT INTO public.product_physical (product_id, weight_g, height_cm, width_cm, length_cm, diameter_cm, circumference_cm, capacity_ml)
  VALUES (v_pid, NULLIF(s.weight_g,0), NULLIF(s.height_cm,0), NULLIF(s.width_cm,0), NULLIF(s.length_cm,0), NULLIF(s.diameter_cm,0), NULLIF(s.circumference_cm,0), NULLIF(s.capacity_ml,0))
  ON CONFLICT (product_id) DO UPDATE SET
    weight_g         = COALESCE(public.product_physical.weight_g,         EXCLUDED.weight_g),
    height_cm        = COALESCE(public.product_physical.height_cm,        EXCLUDED.height_cm),
    width_cm         = COALESCE(public.product_physical.width_cm,         EXCLUDED.width_cm),
    length_cm        = COALESCE(public.product_physical.length_cm,        EXCLUDED.length_cm),
    diameter_cm      = COALESCE(public.product_physical.diameter_cm,      EXCLUDED.diameter_cm),
    circumference_cm = COALESCE(public.product_physical.circumference_cm, EXCLUDED.circumference_cm),
    capacity_ml      = COALESCE(public.product_physical.capacity_ml,      EXCLUDED.capacity_ml),
    updated_at       = now();

  -- Material (F2.2, F4b): a Prata guarda os tipos de material decididos (material_type_ids) e a origem. Os
  -- extratores do Ouro continuam sendo quem liga o material do produto; daqui vai para product_materials a
  -- ESCOLHA HUMANA feita na Prata (origem humano, so o que ainda falta) e o de-para (origem depara) SO quando
  -- o produto nao tem nenhum material no Ouro. Nunca troca nem tira vinculo que ja existe, e material
  -- travado no produto (locked_fields) nao e tocado.
  PERFORM public.fn_padronizacao_decidir_material(p_id);
  SELECT material_type_ids, material_origem INTO v_mat_ids, v_mat_origem
    FROM public.produtos_padronizacao WHERE id = p_id;
  IF v_mat_ids IS NOT NULL AND NOT ('materials' = ANY(v_locked))
     AND (v_mat_origem = 'humano'
          OR (v_mat_origem = 'depara'
              AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = v_pid))) THEN
    INSERT INTO public.product_materials (organization_id, product_id, material_id, part, sort_order, is_active)
    SELECT p.organization_id, v_pid, u.mid, 'corpo', u.ord::integer, true
      FROM unnest(v_mat_ids) WITH ORDINALITY AS u(mid, ord)
      JOIN public.products p ON p.id = v_pid
    ON CONFLICT (product_id, material_id) DO NOTHING;
  END IF;

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$function$;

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
  IF v_md5 <> 'b385d5edfbc04775a0b68363d5f4ea25' THEN
    RAISE EXCEPTION 'pos-check: fn_promote_padronizacao ficou com md5 % (esperado b385d5edfbc04775a0b68363d5f4ea25)', v_md5;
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
