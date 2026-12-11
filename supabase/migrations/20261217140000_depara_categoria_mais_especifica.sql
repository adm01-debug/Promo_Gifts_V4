-- Migration: 20261217140000_depara_categoria_mais_especifica
-- Rollback: supabase/rollbacks/20261217140000_rollback.sql
--
-- Etapa 5 da categorizacao (impedir que volte; aprovada pelo dono em 08/12/2026). Analise em
-- ~/projetos/_tmp/claude/depara_0812 e somarcas_5a.
-- Problemas medidos no de-para de categoria da importacao (fn_promote_padronizacao):
-- - lia so o 1o codigo da "matriz de categorias" da So Marcas, quase sempre uma vitrine comercial
--   ("Lancamentos", "Promocoes", "Kits Especiais", "WELF");
-- - codigos amplos apontavam para uma subcategoria final errada (ex.: "Copos, Canecas, Squeezes e
--   Garrafas" -> Squeeze; "Utensilios e Utilidades" -> Talheres; "Pessoal" -> Necessaire couro);
-- - a cada carga regravava a categoria de quem ja estava numa subcategoria final;
-- - erro no de-para era engolido em silencio.
-- O que muda:
-- 1. supplier_categories.ignorar_na_categorizacao: vitrines e codigos que misturam tipos de produto.
-- 2. So Marcas: 10 codigos marcados para ignorar; 32 codigos ligados ao no mais especifico da
--    arvore (ex.: "Kit Queijo Personalizado" -> Bar | Cozinha > Artigos | Queijo > Kit Queijo).
-- 3. fn_promote_padronizacao: le todos os codigos, ignora os marcados, fica com o destino mais especifico,
--    nunca tira produto de subcategoria final e registra WARNING em vez de engolir erro. O motor e o
--    mesmo para qualquer fornecedor com campo de categoria em supplier_field_mappings.
--    Com categoria atual, so aceita destino que fique embaixo dela (nunca sobe nem troca de ramo).
-- Simulacao na copia do banco (02/12) contra as decisoes produto a produto da etapa 3:
-- subcategoria final certa em 34 de 41 casos; categoria-mae no ramo certo em 656 de 730.
-- Produtos com category_id travado nao sao tocados (regra de sempre).
-- 4. fn_promote_padronizacao tambem grava products.padronizacao_id (INSERT e UPDATE), como a 20260928212000
--    (back-link Gold->Silver): esta funcao reescreve o corpo vivo e, sem isso, apagaria o back-link.

ALTER TABLE public.supplier_categories
  ADD COLUMN IF NOT EXISTS ignorar_na_categorizacao boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.supplier_categories.ignorar_na_categorizacao IS
  'true = codigo do fornecedor e vitrine comercial ou mistura tipos de produto; a importacao nao usa para escolher categoria.';

-- copia do de-para da So Marcas antes da mudanca (rollback)
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_depara_somarcas_20261208 AS
SELECT sc.id AS supplier_category_id, sc.supplier_code, scm.id AS mapping_id, scm.category_id
  FROM public.supplier_categories sc
  LEFT JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
 WHERE sc.supplier_id = '841cd690-210a-422a-908c-7676828db272';
ALTER TABLE public._bkp_depara_somarcas_20261208 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_depara_somarcas_20261208 FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  v_sup constant uuid := '841cd690-210a-422a-908c-7676828db272';
  v_ign int; v_map int := 0; v_faltou text := '';
  x record; v_sc uuid; v_cat uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = v_sup) THEN
    RAISE NOTICE 'So Marcas nao encontrada: nada a fazer no de-para';
    RETURN;
  END IF;

  INSERT INTO public.supplier_categories (supplier_id, supplier_code, supplier_name, ignorar_na_categorizacao)
  SELECT v_sup, c, c, true FROM unnest(ARRAY['Lançamentos', 'Promoções', 'Kits Especiais', 'WELF', 'Onboarding / Boas Vindas / Integração', 'Copos, Canecas, Squeezes e Garrafas', 'Utensílios e Utilidades', 'Pessoal', 'Mochilas, Malas e Necessaires', 'Bolsas Térmicas e Sacolas']) AS c
  ON CONFLICT (supplier_id, supplier_code) DO UPDATE SET ignorar_na_categorizacao = true;
  GET DIAGNOSTICS v_ign = ROW_COUNT;

  FOR x IN SELECT * FROM (VALUES
    ('Kit Churrasco Personalizado', 'BAR | COZINHA > ARTIGOS | CHURRASCO > KIT CHURRASCO'),
    ('Kit Queijo Personalizado', 'BAR | COZINHA > ARTIGOS | QUEIJO > KIT QUEIJO'),
    ('Kit Vinho Personalizado', 'BAR | COZINHA > ARTIGOS | VINHO > KIT VINHO'),
    ('Kit Pizza Personalizado', 'BAR | COZINHA > ARTIGOS | PIZZA > KIT PIZZA'),
    ('Pizza', 'BAR | COZINHA > ARTIGOS | PIZZA'),
    ('Kit Caipirinha Personalizado', 'BAR | COZINHA > ARTIGOS | CAIPIRINHA > KIT CAIPIRINHA'),
    ('Kit café personalizado', 'BAR | COZINHA > ARTIGOS | CAFÉ > KIT CAFÉ'),
    ('Kit chá para presentear', 'BAR | COZINHA > ARTIGOS | CHÁ > KIT CHÁ'),
    ('Kit Gin Personalizado', 'BAR | COZINHA > COQUETELEIRA | BAR > KIT DRINK'),
    ('Coqueteleira Personalizada', 'BAR | COZINHA > COQUETELEIRA | BAR'),
    ('Caneca Personalizada', 'BAR | COZINHA > CANECAS'),
    ('Copos Personalizados', 'BAR | COZINHA > COPOS'),
    ('Taças Personalizadas', 'BAR | COZINHA > TAÇAS'),
    ('Balde de Gelo Personalizado', 'BAR | COZINHA > BALDES | GELO'),
    ('Tábua Personalizada', 'BAR | COZINHA > ARTIGOS | CHURRASCO > ACESSÓRIOS | CHURRASCO > TÁBUA COZINHA'),
    ('Petisqueira Personalizada', 'BAR | COZINHA > PETISQUEIRAS'),
    ('Caneta Personalizada', 'PAPELARIA | ESCRITÓRIO > CANETAS'),
    ('Caderneta Personalizada', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > CADERNETAS'),
    ('Caderno Personalizado', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > CADERNOS'),
    ('Bloco de Notas Personalizado', 'PAPELARIA | ESCRITÓRIO > CADERNETAS | CADERNOS | BLOCOS > BLOCOS'),
    ('Chaveiro Personalizado', 'CHAVEIROS'),
    ('Mochila Personalizada', 'PAPELARIA | ESCRITÓRIO > MOCHILAS'),
    ('Mala Personalizada', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM'),
    ('Necessaire Personalizada', 'ESPORTES | AVENTURA | LAZER | VIAGEM > VIAGEM > NECESSAIRE'),
    ('Sacolas Personalizadas', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > SACOLA | ECOBAG'),
    ('Bolsa Térmica Personalizada', 'ESPORTES | AVENTURA | LAZER | VIAGEM > LAZER > TÉRMICOS | COSTURÁVEIS > BOLSA TÉRMICA'),
    ('Canivete Personalizado', 'AGRO > CUTELARIA'),
    ('Guarda-chuva Personalizado', 'GUARDA CHUVA'),
    ('Kit de Ferramentas Personalizado', 'FERRAMENTAS | UTILIDADES > KIT FERRAMENTAS'),
    ('Porta-cartão Personalizado', 'ROUPAS | CALÇADOS | ACESSÓRIOS > ACESSÓRIOS'),
    ('Escritório', 'PAPELARIA | ESCRITÓRIO'),
    ('Churrasco', 'BAR | COZINHA > ARTIGOS | CHURRASCO')
  ) AS t(code, caminho) LOOP
    SELECT id INTO v_cat FROM public.categories
     WHERE is_active AND upper(full_path_readable) = upper(x.caminho) LIMIT 1;
    IF v_cat IS NULL THEN v_faltou := v_faltou || x.code || '; '; CONTINUE; END IF;
    INSERT INTO public.supplier_categories (supplier_id, supplier_code, supplier_name)
    VALUES (v_sup, x.code, x.code)
    ON CONFLICT (supplier_id, supplier_code) DO UPDATE SET ignorar_na_categorizacao = false
    RETURNING id INTO v_sc;
    -- um destino por codigo: reaponta o que existia, senao cria
    UPDATE public.supplier_category_mappings SET category_id = v_cat
     WHERE id = (SELECT id FROM public.supplier_category_mappings WHERE supplier_category_id = v_sc ORDER BY created_at LIMIT 1);
    IF NOT FOUND THEN
      INSERT INTO public.supplier_category_mappings (supplier_category_id, category_id, confidence)
      VALUES (v_sc, v_cat, 1.00);
    END IF;
    v_map := v_map + 1;
  END LOOP;

  RAISE NOTICE 'De-para So Marcas: % codigos marcados para ignorar, % codigos ligados ao no mais especifico%',
    v_ign, v_map, CASE WHEN v_faltou <> '' THEN '; caminho nao encontrado: ' || v_faltou ELSE '' END;
END $$;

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
  v_cat_src  text;
  v_cat_l1   text;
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

  -- Categoria pelo de-para do fornecedor (20261217140000).
  -- Le TODOS os codigos do campo de categoria (separados por '|'), nao so o 1o; ignora os codigos marcados
  -- em supplier_categories.ignorar_na_categorizacao (vitrines comerciais e codigos que misturam tipos de
  -- produto) e fica com o destino mais especifico (nivel mais fundo; empate: ordem do fornecedor).
  IF s.raw_id IS NOT NULL AND NOT ('category_id' = ANY(v_locked)) THEN
    BEGIN
      SELECT sfm.source_field INTO v_cat_src
      FROM public.supplier_field_mappings sfm
      WHERE sfm.supplier_id = s.supplier_id AND sfm.target_field = 'categories'
      LIMIT 1;
      IF v_cat_src IS NOT NULL THEN
        SELECT COALESCE(spr.raw_data ->> v_cat_src, '')
        INTO v_cat_l1
        FROM public.supplier_products_raw spr WHERE spr.id = s.raw_id;
        IF v_cat_l1 IS NOT NULL AND TRIM(v_cat_l1) <> '' THEN
          SELECT scm.category_id INTO v_cat_id
          FROM unnest(string_to_array(v_cat_l1, '|')) WITH ORDINALITY AS e(code, ord)
          JOIN public.supplier_categories sc
            ON sc.supplier_id = s.supplier_id AND TRIM(sc.supplier_code) = TRIM(e.code)
           AND NOT sc.ignorar_na_categorizacao
          JOIN public.supplier_category_mappings scm ON scm.supplier_category_id = sc.id
          JOIN public.categories c ON c.id = scm.category_id AND c.is_active
          WHERE TRIM(e.code) <> ''
          ORDER BY c.level DESC NULLS LAST, e.ord
          LIMIT 1;
        END IF;
      END IF;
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

  UPDATE public.produtos_padronizacao SET status = 'promoted', product_id = v_pid, updated_at = now()
  WHERE id = p_id;

  RETURN jsonb_build_object('success', true, 'created', v_is_new, 'product_id', v_pid);
END;
$$;
