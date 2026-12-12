-- Rollback: 20261209180000_silver_guarda_tecnica_cor_material
-- Volta fn_promote_padronizacao ao texto da 20261209140000 e fn_padvar_sync ao da 20260703151305, tira as
-- duas decisoras, os dois gatilhos de escolha humana e as colunas novas (tecnica_*, material_* em
-- produtos_padronizacao; color_origem em produtos_padronizacao_variantes). Nada se apaga: antes de tirar as
-- colunas, o que estava nelas (inclusive as escolhas humanas feitas na Prata) vai para
-- public._bkp_pad_tecnica_material_20261209180000 e public._bkp_padvar_color_origem_20261209180000, que ficam
-- guardadas. O material que uma escolha humana ja tenha inserido em product_materials fica no Ouro.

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

-- fn_padvar_sync: texto da 20260703151305 (sem color_origem)
CREATE OR REPLACE FUNCTION public.fn_padvar_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- fix_version: padvar-sync-color-resolution-2026-07-03
  -- ANTI-REGRESSÃO (Lovable bot): não remover auto-resolve de color_id abaixo.
  -- DRY RUN validado: 496 variantes resolvidas com 100% de acerto.

  -- STEP 1: Vínculo com produto-pai (comportamento original preservado)
  IF NEW.pad_id IS NULL AND NEW.parent_reference IS NOT NULL THEN
    SELECT p.id INTO NEW.pad_id
    FROM public.produtos_padronizacao p
    WHERE p.supplier_id = NEW.supplier_id
      AND p.supplier_reference = NEW.parent_reference
    LIMIT 1;
  END IF;

  -- STEP 2: Auto-resolução de color_id via fn_match_canonical_color
  -- Chamada apenas quando color_id não veio preenchido (respeita override manual).
  -- A função busca em: color_variations (P1), supplier_colors→equivalences (P3),
  -- color_synonym_map (P3.5), tabela de sinônimos inline (P4.5), color_groups (P5).
  IF NEW.color_id IS NULL THEN
    NEW.color_id := public.fn_match_canonical_color(NEW.color_name, NEW.color_hex);
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_pad_tecnica_escolha_humana ON public.produtos_padronizacao;
DROP TRIGGER IF EXISTS trg_pad_material_escolha_humana ON public.produtos_padronizacao;
DROP FUNCTION IF EXISTS public.fn_pad_tecnica_escolha_humana();
DROP FUNCTION IF EXISTS public.fn_pad_material_escolha_humana();
DROP FUNCTION IF EXISTS public.fn_padronizacao_decidir_tecnica(uuid);
DROP FUNCTION IF EXISTS public.fn_padronizacao_decidir_material(uuid);

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_pad_tecnica_material_20261209180000 (
  id                   uuid,
  tecnica_codigo       varchar(30),
  tecnica_origem       text,
  tecnica_decidida_em  timestamptz,
  material_type_ids    uuid[],
  material_origem      text,
  material_decidido_em timestamptz,
  guardado_em          timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_pad_tecnica_material_20261209180000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_pad_tecnica_material_20261209180000 FROM PUBLIC, anon, authenticated;

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_padvar_color_origem_20261209180000 (
  id           uuid,
  color_origem text,
  guardado_em  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public._bkp_padvar_color_origem_20261209180000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_padvar_color_origem_20261209180000 FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'produtos_padronizacao'
                AND column_name = 'tecnica_codigo') THEN
    INSERT INTO public._bkp_pad_tecnica_material_20261209180000
      (id, tecnica_codigo, tecnica_origem, tecnica_decidida_em, material_type_ids, material_origem, material_decidido_em)
    SELECT id, tecnica_codigo, tecnica_origem, tecnica_decidida_em, material_type_ids, material_origem, material_decidido_em
      FROM public.produtos_padronizacao
     WHERE tecnica_codigo IS NOT NULL OR tecnica_origem IS NOT NULL
        OR material_type_ids IS NOT NULL OR material_origem IS NOT NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'produtos_padronizacao_variantes'
                AND column_name = 'color_origem') THEN
    INSERT INTO public._bkp_padvar_color_origem_20261209180000 (id, color_origem)
    SELECT id, color_origem FROM public.produtos_padronizacao_variantes WHERE color_origem IS NOT NULL;
  END IF;
END;
$$;

ALTER TABLE public.produtos_padronizacao
  DROP CONSTRAINT IF EXISTS chk_pad_tecnica_com_origem,
  DROP CONSTRAINT IF EXISTS chk_pad_tecnica_origem,
  DROP CONSTRAINT IF EXISTS chk_pad_material_com_origem,
  DROP CONSTRAINT IF EXISTS chk_pad_material_origem,
  DROP COLUMN IF EXISTS tecnica_decidida_em,
  DROP COLUMN IF EXISTS tecnica_origem,
  DROP COLUMN IF EXISTS tecnica_codigo,
  DROP COLUMN IF EXISTS material_decidido_em,
  DROP COLUMN IF EXISTS material_origem,
  DROP COLUMN IF EXISTS material_type_ids;

ALTER TABLE public.produtos_padronizacao_variantes
  DROP CONSTRAINT IF EXISTS chk_padvar_color_origem,
  DROP COLUMN IF EXISTS color_origem;
