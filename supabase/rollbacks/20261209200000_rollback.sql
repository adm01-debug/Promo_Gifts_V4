-- Rollback de 20261209200000_f4b_traducao_tecnica_por_fornecedor_e_material_depara_no_ouro
-- Nada e apagado: as copias de seguranca ficam (renomeadas com o sufixo _revertido); so saem do de-para as linhas
-- que a migration criou, e do Ouro os vinculos de material que ela inseriu (o gatilho de arquivo de
-- product_materials guarda a copia de cada linha removida) com a categoria/data de ecologia que o gatilho de material
-- eco ligou por causa deles.
-- ATENCAO: o codigo de tecnica que o Ouro ja recebeu pela promocao (products.engraving_type) NAO e desfeito aqui:
-- a migration nao escreve na tecnica do Ouro, so a promocao escreve, e nao ha registro do valor anterior de cada
-- produto promovido depois. A promocao volta a copiar o texto do fornecedor na proxima vez que a linha for promovida.
-- products.updated_at dos produtos que receberam material fica com a data da volta (os gatilhos de products o regravam).

DO $rb$
DECLARE n_svm int; n_cri int; n_pad int; n_pm int; n_prod int; t text; v_trg_svm text;
BEGIN
  IF to_regclass('public._bkp_f4b_svm_20261209200000') IS NULL
     OR to_regclass('public._bkp_f4b_svm_mudancas_20261209200000') IS NULL
     OR to_regclass('public._bkp_f4b_pad_tec_20261209200000') IS NULL
     OR to_regclass('public._bkp_f4b_prod_mat_20261209200000') IS NULL
     OR to_regclass('public._bkp_f4b_pm_criadas_20261209200000') IS NULL THEN
    RAISE EXCEPTION 'rollback 20261209200000: copia de seguranca nao existe; abortado';
  END IF;
  PERFORM set_config('app.write_source',     'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true',     true);

  -- material: os vinculos inseridos pela migration saem; materials/auto_material do produto voltam
  DELETE FROM public.product_materials pm
   USING public._bkp_f4b_pm_criadas_20261209200000 c WHERE c.id = pm.id;
  GET DIAGNOSTICS n_pm = ROW_COUNT;
  -- categoria/data de ecologia que o gatilho de material eco ligou por causa desses vinculos (so as criadas aqui)
  DELETE FROM public.product_category_assignments a
   USING public._bkp_f4b_prod_mat_20261209200000 b
   WHERE a.product_id = b.product_id AND a.category_id = ANY(b.pca_criadas) AND NOT a.is_primary;
  DELETE FROM public.product_commemorative_dates d
   USING public._bkp_f4b_prod_mat_20261209200000 b
   WHERE d.product_id = b.product_id AND d.commemorative_date_id = ANY(b.datas_criadas);
  -- (updated_at do produto nao volta: os gatilhos de products o regravam; ele fica com a data da volta)
  UPDATE public.products p
     SET materials = b.materials, auto_material = b.auto_material
    FROM public._bkp_f4b_prod_mat_20261209200000 b
   WHERE b.product_id = p.id
     AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = p.id AND pm.is_active);
  GET DIAGNOSTICS n_prod = ROW_COUNT;

  -- de-para: linhas criadas saem; destinos corrigidos voltam ao que eram
  DELETE FROM public.supplier_value_mappings m
   USING public._bkp_f4b_svm_mudancas_20261209200000 c WHERE c.id = m.id AND c.acao = 'criada';
  GET DIAGNOSTICS n_cri = ROW_COUNT;
  SELECT tgenabled::text INTO v_trg_svm FROM pg_trigger
   WHERE tgrelid = 'public.supplier_value_mappings'::regclass AND tgname = 'set_updated_at_trigger';
  ALTER TABLE public.supplier_value_mappings DISABLE TRIGGER set_updated_at_trigger;
  UPDATE public.supplier_value_mappings m SET target_value = b.target_value
    FROM public._bkp_f4b_svm_20261209200000 b
   WHERE b.id = m.id AND m.target_value IS DISTINCT FROM b.target_value;
  GET DIAGNOSTICS n_svm = ROW_COUNT;
  UPDATE public.supplier_value_mappings m SET updated_at = b.updated_at
    FROM public._bkp_f4b_svm_20261209200000 b
   WHERE b.id = m.id AND m.updated_at IS DISTINCT FROM b.updated_at;
  IF v_trg_svm IS DISTINCT FROM 'D' THEN
    ALTER TABLE public.supplier_value_mappings ENABLE TRIGGER set_updated_at_trigger;
  END IF;

  -- Prata: tecnica como estava (gatilhos de updated_at/status/dimensoes desligados so durante a volta)
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER set_updated_at_trigger;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_aa_pad_sync_status;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_sync_dimensions_display;
  PERFORM set_config('app.tecnica_decisor', 'on', true);
  UPDATE public.produtos_padronizacao s
     SET tecnica_codigo = b.tecnica_codigo, tecnica_origem = b.tecnica_origem, tecnica_decidida_em = b.tecnica_decidida_em
    FROM public._bkp_f4b_pad_tec_20261209200000 b
   WHERE b.padronizacao_id = s.id
     AND (s.tecnica_codigo IS DISTINCT FROM b.tecnica_codigo OR s.tecnica_origem IS DISTINCT FROM b.tecnica_origem
          OR s.tecnica_decidida_em IS DISTINCT FROM b.tecnica_decidida_em);
  GET DIAGNOSTICS n_pad = ROW_COUNT;
  PERFORM set_config('app.tecnica_decisor', 'off', true);
  ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER set_updated_at_trigger;
  ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_aa_pad_sync_status;
  ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_sync_dimensions_display;

  RAISE NOTICE 'rollback 20261209200000: % vinculo(s) de material removido(s), % produto(s) restaurado(s), % de-para removido(s), % destino(s) restaurado(s), % linha(s) da Prata restaurada(s)',
    n_pm, n_prod, n_cri, n_svm, n_pad;

  -- copias de seguranca ficam, com o sufixo de revertido (uma nova aplicacao cria copias novas)
  FOREACH t IN ARRAY ARRAY['_bkp_f4b_svm_20261209200000', '_bkp_f4b_svm_mudancas_20261209200000',
                           '_bkp_f4b_pad_tec_20261209200000', '_bkp_f4b_prod_mat_20261209200000',
                           '_bkp_f4b_pm_criadas_20261209200000'] LOOP
    IF to_regclass('public.' || t || '_revertido') IS NULL THEN
      EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, t || '_revertido');
    ELSE
      EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, t || '_revertido_' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
    END IF;
  END LOOP;
END;
$rb$;

-- promocao: volta ao texto da 20261209180000 (o de-para de material deixa de ir para o Ouro)
CREATE OR REPLACE FUNCTION "public"."fn_promote_padronizacao"("p_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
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
    INSERT INTO public.products (organization_id, supplier_id, supplier_reference, sku, name, is_active, product_type, category_id)
    VALUES (v_org, s.supplier_id, s.supplier_reference,
            COALESCE(s.supplier_reference, s.name),
            COALESCE(v_display_name, s.name, 'Produto ' || s.supplier_reference),
            true, 'product', 'c0000000-0000-0000-0000-000000000000')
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

  -- Material (F2.2): a Prata guarda os tipos de material decididos (material_type_ids) e a origem. Os
  -- extratores do Ouro continuam sendo quem liga o material do produto; daqui so a ESCOLHA HUMANA feita na
  -- Prata (origem humano) vai para product_materials, e so o que ainda falta: nunca troca nem tira vinculo
  -- que ja existe, e material travado no produto (locked_fields) nao e tocado.
  PERFORM public.fn_padronizacao_decidir_material(p_id);
  SELECT material_type_ids, material_origem INTO v_mat_ids, v_mat_origem
    FROM public.produtos_padronizacao WHERE id = p_id;
  IF v_mat_origem = 'humano' AND v_mat_ids IS NOT NULL AND NOT ('materials' = ANY(v_locked)) THEN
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
$$;


REVOKE ALL ON FUNCTION public.fn_promote_padronizacao(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_promote_padronizacao(uuid) TO service_role;
