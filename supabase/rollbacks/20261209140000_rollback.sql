-- Rollback: 20261209140000_silver_guarda_categoria_decidida
-- Volta fn_promote_padronizacao ao texto da 20261209050000 (a regra de categoria volta para dentro dela),
-- tira a decisora, o gatilho de escolha humana e as 3 colunas novas de produtos_padronizacao. Nada se
-- apaga: antes de tirar as colunas, o que estava nelas (inclusive as escolhas humanas feitas na Prata) vai
-- para public._bkp_pad_categoria_decidida_20261209140000, que fica guardada.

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
  v_raw      jsonb;
  v_existing_cat uuid := NULL;
  v_pca_cat  uuid    := NULL;
  v_min_qty  integer := NULL;
  v_display_name text;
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

  -- Categoria pelo de-para do fornecedor (20261208210000; leitura dos codigos em fn_depara_categoria desde a
  -- 20261208230000). Le todos os codigos do campo de categoria do fornecedor, no formato de cada um
  -- (supplier_field_mappings.transform_type), ignora os codigos marcados em
  -- supplier_categories.ignorar_na_categorizacao (vitrines comerciais e codigos que misturam tipos de
  -- produto) e fica com o destino mais especifico (nivel mais fundo; empate: ordem do fornecedor).
  IF NOT ('category_id' = ANY(v_locked)) THEN
    BEGIN
      IF s.raw_id IS NOT NULL THEN
        SELECT spr.raw_data INTO v_raw FROM public.supplier_products_raw spr WHERE spr.id = s.raw_id;
      END IF;
      v_cat_id := public.fn_depara_categoria(s.supplier_id, v_raw, to_jsonb(s));
    EXCEPTION WHEN OTHERS THEN
      -- nao derruba a importacao, mas deixa rastro no log do banco (antes era engolido em silencio)
      RAISE WARNING 'fn_promote_padronizacao: de-para de categoria falhou (padronizacao %): %', p_id, SQLERRM;
      v_cat_id := NULL;
    END;
  END IF;

  -- O de-para so aprofunda: com categoria atual, so aceita destino que fique EMBAIXO dela (mais
  -- especifico, mesmo ramo). Nunca tira produto de subcategoria final, nunca sobe de nivel e nunca
  -- troca de ramo sozinho; o que nao chega a uma subcategoria final fica para revisao humana.
  -- "Outros" (c0000000-...0000, sem subcategorias) e categoria desativada contam como SEM categoria:
  -- senao o produto que caiu ali nunca sai, mesmo depois de cadastrar o codigo do fornecedor.
  IF v_cat_id IS NOT NULL AND v_existing_cat IS NOT NULL AND v_cat_id <> v_existing_cat
     AND v_existing_cat <> 'c0000000-0000-0000-0000-000000000000'::uuid
     AND EXISTS (SELECT 1 FROM public.categories ce WHERE ce.id = v_existing_cat AND ce.is_active)
     AND NOT EXISTS (
       WITH RECURSIVE acima AS (
         SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id = v_cat_id
         UNION ALL
         SELECT c.id, c.parent_id, a.n + 1 FROM public.categories c JOIN acima a ON c.id = a.parent_id WHERE a.n < 20
       )
       SELECT 1 FROM acima WHERE acima.parent_id = v_existing_cat
     ) THEN
    v_cat_id := NULL;
  END IF;

  -- A categoria principal escolhida por uma pessoa (PCA is_primary, curadoria) tambem vence o de-para:
  -- o destino so vale se estiver na mesma linha dela (acima, igual ou embaixo). Sem isso o de-para
  -- aprofundava category_id para um ramo irmao do da PCA (ex.: Bar | Cozinha -> Kit Queijo com a PCA em
  -- Artigos | Vinho) e o produto ficava com category_id e PCA divergentes (achado B2/G-09).
  IF v_cat_id IS NOT NULL THEN
    SELECT pca.category_id INTO v_pca_cat
      FROM public.product_category_assignments pca
      JOIN public.categories cp ON cp.id = pca.category_id AND cp.is_active
     WHERE pca.product_id = v_pid AND pca.is_primary
       AND pca.category_id <> 'c0000000-0000-0000-0000-000000000000'::uuid
     ORDER BY pca.created_at
     LIMIT 1;
    IF v_pca_cat IS NOT NULL AND v_pca_cat <> v_cat_id AND NOT EXISTS (
         WITH RECURSIVE acima AS (
           SELECT k.id, k.parent_id, 1 AS n FROM public.categories k WHERE k.id IN (v_cat_id, v_pca_cat)
           UNION ALL
           SELECT c.id, c.parent_id, a.n + 1 FROM public.categories c JOIN acima a ON c.id = a.parent_id WHERE a.n < 20
         )
         SELECT 1 FROM acima WHERE acima.parent_id IN (v_cat_id, v_pca_cat)
       ) THEN
      v_cat_id := NULL;
    END IF;
  END IF;

  IF v_cat_id IS NULL AND v_existing_cat IS NULL AND NOT ('category_id' = ANY(v_locked)) THEN
    v_cat_id := public.fn_promote_category_fallback(s.name);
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
    engraving_type     = CASE WHEN 'engraving_type'     = ANY(v_locked) THEN p.engraving_type     ELSE COALESCE(s.engraving_type,     p.engraving_type)     END,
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

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_promote_padronizacao(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_promote_padronizacao(uuid) TO service_role;

DROP TRIGGER IF EXISTS trg_pad_categoria_escolha_humana ON public.produtos_padronizacao;
DROP FUNCTION IF EXISTS public.fn_pad_categoria_escolha_humana();
DROP FUNCTION IF EXISTS public.fn_padronizacao_decidir_categoria(uuid);

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_pad_categoria_decidida_20261209140000 (
  id                    uuid,
  categoria_id          uuid,
  categoria_origem      text,
  categoria_decidida_em timestamptz,
  guardado_em           timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_pad_categoria_decidida_20261209140000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_pad_categoria_decidida_20261209140000 FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'produtos_padronizacao'
                AND column_name = 'categoria_id') THEN
    INSERT INTO public._bkp_pad_categoria_decidida_20261209140000 (id, categoria_id, categoria_origem, categoria_decidida_em)
    SELECT id, categoria_id, categoria_origem, categoria_decidida_em
      FROM public.produtos_padronizacao
     WHERE categoria_id IS NOT NULL OR categoria_origem IS NOT NULL;
  END IF;
END;
$$;

ALTER TABLE public.produtos_padronizacao
  DROP CONSTRAINT IF EXISTS chk_pad_categoria_com_origem,
  DROP CONSTRAINT IF EXISTS chk_pad_categoria_origem,
  DROP COLUMN IF EXISTS categoria_decidida_em,
  DROP COLUMN IF EXISTS categoria_origem,
  DROP COLUMN IF EXISTS categoria_id;
