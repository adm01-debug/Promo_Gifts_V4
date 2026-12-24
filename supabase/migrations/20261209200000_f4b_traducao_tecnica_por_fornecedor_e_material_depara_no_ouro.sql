-- Migration: 20261209200000_f4b_traducao_tecnica_por_fornecedor_e_material_depara_no_ouro
-- Rollback: supabase/rollbacks/20261209200000_rollback.sql
-- Depende de (nesta ordem): 20261209180000 (#4691: Prata guarda tecnica/material/cor; empilhada na #4663 com a #4681)
-- e 20261209190000 (#4717, F4a). A fn_promote_padronizacao que este arquivo substitui e a da 20261209180000.
--
-- Pacote F4b (doc 17). Duas decisoes do dono (09/12), ambas ja previstas na F2.2 e deixadas para depois porque
-- mudam o Ouro:
--
-- (1) Traducao de tecnica por fornecedor. A #4691 ligou o de-para de tecnica em supplier_value_mappings
--     (field_type 'technique'), mas nenhum dos 42 destinos era codigo valido de tecnicas_gravacao (todos So Marcas:
--     LAS1, SER1, UV1). A evidencia vem dos produtos com tecnica escolhida por pessoa (Prata tecnica_origem
--     'humano'): cada par (texto do fornecedor, codigo Promo) conta como um produto. Texto = o da Prata
--     (produtos_padronizacao.engraving_type) e o do Bronze (campo mapeado em supplier_field_mappings para
--     engraving_type). Regra: para cada fornecedor e texto, cadastra o destino SO com pelo menos 5 produtos e pelo
--     menos 90% no mesmo codigo. Destino ja valido nunca e trocado. Dos 42, o destino invalido e corrigido quando ha
--     evidencia; sem evidencia fica como esta (inerte). Texto que e medida de area ("4 cm x 0,8 cm", XBZ) nao e
--     texto de tecnica e nao entra, mesmo passando na regra numerica. A decisora (fn_padronizacao_decidir_tecnica)
--     NAO muda: so passa a achar destino valido. Produto com tecnica travada (locked_fields) nunca muda: a decisora
--     devolve o codigo que ele ja tem. A Prata e preenchida (tecnica_codigo/origem) para as linhas cujo texto agora
--     tem destino; o Ouro so recebe o codigo na proxima promocao da linha (a promocao ja copia tecnica_codigo).
-- (2) Material do de-para vai para o Ouro SO quando o produto nao tem nenhum material hoje (nenhuma linha em
--     product_materials) e o material nao esta travado. Nunca sobrescreve material existente nem travado. A
--     fn_promote_padronizacao passa a copiar a origem 'depara' com essa condicao (antes so copiava a escolha
--     'humano') e a migration preenche os produtos que ja estao nessa situacao.
--
-- Nada e apagado. Copias de seguranca (RLS, sem policy, na allowlist): _bkp_f4b_svm_* (de-para como estava e o que a
-- migration criou/corrigiu, com a evidencia), _bkp_f4b_pad_tec_* (tecnica da Prata antes), _bkp_f4b_prod_mat_* e
-- _bkp_f4b_pm_criadas_* (material do Ouro). O rollback devolve tudo e renomeia as copias.

-- ════════ (A) copias de seguranca ════════
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4b_svm_20261209200000 AS
  SELECT m.*, now() AS copiado_em
    FROM public.supplier_value_mappings m
   WHERE m.field_type = 'technique';

-- soft-delete-exempt: registro do que a migration criou ou corrigiu no de-para, com a evidencia (append-only)
CREATE TABLE IF NOT EXISTS public._bkp_f4b_svm_mudancas_20261209200000 (
  id          uuid PRIMARY KEY,                         -- supplier_value_mappings.id
  acao        text NOT NULL CHECK (acao IN ('criada', 'corrigida')),
  supplier_id uuid NOT NULL,
  source_value text NOT NULL,
  target_value text NOT NULL,
  n_produtos  integer NOT NULL,                         -- produtos de escolha humana com este texto
  parte       numeric(5,4) NOT NULL,                    -- fatia deles que concorda com target_value
  criado_em   timestamptz NOT NULL DEFAULT now()
);

-- soft-delete-exempt: lista do material de produto que a migration insere, so para o rollback (append-only)
CREATE TABLE IF NOT EXISTS public._bkp_f4b_pm_criadas_20261209200000 (
  id         uuid PRIMARY KEY,                          -- product_materials.id
  product_id uuid NOT NULL,
  criado_em  timestamptz NOT NULL DEFAULT now()
);

-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4b_prod_mat_20261209200000 (
  product_id    uuid PRIMARY KEY,
  materials     jsonb,
  auto_material text,
  updated_at    timestamptz,
  pca_criadas   uuid[],                                  -- categorias que o gatilho de material eco ligou ao produto
  datas_criadas uuid[],                                  -- datas comemorativas que o mesmo gatilho ligou
  copiado_em    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public._bkp_f4b_svm_20261209200000 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_f4b_svm_mudancas_20261209200000 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_f4b_pm_criadas_20261209200000 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public._bkp_f4b_prod_mat_20261209200000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_f4b_svm_20261209200000 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public._bkp_f4b_svm_mudancas_20261209200000 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public._bkp_f4b_pm_criadas_20261209200000 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public._bkp_f4b_prod_mat_20261209200000 FROM PUBLIC, anon, authenticated;

-- ════════ (B) traducao de tecnica: cadastra/corrige o de-para pela evidencia ════════
DO $f4b$
DECLARE
  r            record;
  v_id         uuid;
  v_alvo       text;
  v_fortes     integer := 0;
  v_criadas    integer := 0;
  v_corrigidas integer := 0;
  v_validos    integer := 0;
  v_medida     integer := 0;
  v_ja_codigo  integer := 0;
  v_existentes integer;
BEGIN
  -- pares (produto, texto, codigo): so produtos com tecnica escolhida por pessoa, pelo texto da Prata e pelo do Bronze
  CREATE TEMP TABLE f4b_par ON COMMIT DROP AS
  SELECT p.id AS pad_id, p.supplier_id, t.texto, t.original, p.tecnica_codigo AS codigo
    FROM public.produtos_padronizacao p
   CROSS JOIN LATERAL (
          SELECT lower(btrim(p.engraving_type)) AS texto, btrim(p.engraving_type) AS original
          UNION
          SELECT lower(btrim(r2.raw_data ->> fm.source_field)), btrim(r2.raw_data ->> fm.source_field)
            FROM public.supplier_products_raw r2
            JOIN public.supplier_field_mappings fm
              ON fm.supplier_id = p.supplier_id AND fm.target_field = 'engraving_type' AND fm.is_active
           WHERE r2.id = p.raw_id
        ) t
   WHERE p.tecnica_origem = 'humano' AND p.tecnica_codigo IS NOT NULL
     AND t.texto IS NOT NULL AND t.texto <> '';

  CREATE TEMP TABLE f4b_ev ON COMMIT DROP AS
  WITH c AS (
    SELECT supplier_id, texto, codigo, count(DISTINCT pad_id) AS n FROM f4b_par GROUP BY 1, 2, 3
  ), t AS (
    SELECT supplier_id, texto, sum(n)::integer AS total FROM c GROUP BY 1, 2
  )
  SELECT DISTINCT ON (c.supplier_id, c.texto)
         c.supplier_id, c.texto, c.codigo, c.n::integer AS n, t.total,
         round(c.n::numeric / t.total, 4) AS parte,
         (SELECT mode() WITHIN GROUP (ORDER BY f.original)
            FROM f4b_par f WHERE f.supplier_id = c.supplier_id AND f.texto = c.texto) AS original
    FROM c JOIN t USING (supplier_id, texto)
   ORDER BY c.supplier_id, c.texto, c.n DESC, c.codigo;

  FOR r IN SELECT * FROM f4b_ev WHERE total >= 5 AND parte >= 0.9 ORDER BY supplier_id, texto LOOP
    v_fortes := v_fortes + 1;
    -- medida de area nao e texto de tecnica
    IF r.original ~ '^[0-9][0-9.,]*\s*(cm|mm)?\s*x\s*[0-9]' THEN
      v_medida := v_medida + 1;
      CONTINUE;
    END IF;

    v_id := NULL;
    SELECT m.id, m.target_value INTO v_id, v_alvo
      FROM public.supplier_value_mappings m
     WHERE m.supplier_id = r.supplier_id AND m.field_type = 'technique' AND m.is_active
       AND lower(btrim(m.source_value)) = r.texto
     ORDER BY m.created_at, m.id
     LIMIT 1;

    IF v_id IS NOT NULL THEN
      IF EXISTS (SELECT 1 FROM public.tecnicas_gravacao t WHERE t.codigo = v_alvo) THEN
        v_validos := v_validos + 1;                       -- destino ja valido: nunca e trocado
      ELSE
        UPDATE public.supplier_value_mappings SET target_value = r.codigo WHERE id = v_id;
        INSERT INTO public._bkp_f4b_svm_mudancas_20261209200000 (id, acao, supplier_id, source_value, target_value, n_produtos, parte)
        SELECT m.id, 'corrigida', m.supplier_id, m.source_value, m.target_value, r.n, r.parte
          FROM public.supplier_value_mappings m WHERE m.id = v_id;
        v_corrigidas := v_corrigidas + 1;
      END IF;
    ELSIF r.original = r.codigo THEN
      v_ja_codigo := v_ja_codigo + 1;                     -- o texto ja e o codigo Promo: a decisora ja aceita
    ELSE
      INSERT INTO public.supplier_value_mappings (supplier_id, field_type, source_value, target_value, is_active)
      VALUES (r.supplier_id, 'technique', r.original, r.codigo, true)
      ON CONFLICT (supplier_id, field_type, source_value) DO NOTHING
      RETURNING id INTO v_id;
      IF v_id IS NOT NULL THEN
        INSERT INTO public._bkp_f4b_svm_mudancas_20261209200000 (id, acao, supplier_id, source_value, target_value, n_produtos, parte)
        VALUES (v_id, 'criada', r.supplier_id, r.original, r.codigo, r.n, r.parte);
        v_criadas := v_criadas + 1;
      END IF;
    END IF;
  END LOOP;

  SELECT count(*) INTO v_existentes FROM public._bkp_f4b_svm_20261209200000;
  RAISE NOTICE 'F4b tecnica: % texto(s) com evidencia forte; % criado(s), % corrigido(s), % ja valido(s), % ja era codigo, % medida(s) de area ignorada(s); dos % de-para existentes, % ficaram sem evidencia (inertes)',
    v_fortes, v_criadas, v_corrigidas, v_validos, v_ja_codigo, v_medida, v_existentes, v_existentes - v_corrigidas;
END;
$f4b$;

-- ════════ (C) Prata: tecnica decidida para as linhas cujo texto agora tem destino ════════
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE IF NOT EXISTS public._bkp_f4b_pad_tec_20261209200000 AS
  SELECT s.id AS padronizacao_id, s.tecnica_codigo, s.tecnica_origem, s.tecnica_decidida_em, now() AS copiado_em
    FROM public.produtos_padronizacao s
   WHERE EXISTS (SELECT 1
                   FROM public.supplier_value_mappings m
                   JOIN public.tecnicas_gravacao t ON t.codigo = m.target_value
                  WHERE m.supplier_id = s.supplier_id AND m.field_type = 'technique' AND m.is_active
                    AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type)));
ALTER TABLE public._bkp_f4b_pad_tec_20261209200000 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bkp_f4b_pad_tec_20261209200000 FROM PUBLIC, anon, authenticated;

-- Os gatilhos que disparam em qualquer UPDATE (updated_at, status, dimensoes) ficam desligados so durante o
-- preenchimento (a idade da linha e informacao); o estado deles e restaurado. Mesmo molde da 20261209180000.
DO $f4b$
DECLARE
  r        record;
  v_estado jsonb;
  v_n      integer := 0;
  v_mudou  integer;
BEGIN
  SELECT jsonb_object_agg(tgname, tgenabled::text) INTO v_estado
    FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao'::regclass
     AND tgname IN ('set_updated_at_trigger', 'trg_aa_pad_sync_status', 'trg_sync_dimensions_display');

  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER set_updated_at_trigger;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_aa_pad_sync_status;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_sync_dimensions_display;

  FOR r IN SELECT b.padronizacao_id AS id FROM public._bkp_f4b_pad_tec_20261209200000 b ORDER BY b.padronizacao_id LOOP
    PERFORM public.fn_padronizacao_decidir_tecnica(r.id);
    v_n := v_n + 1;
  END LOOP;

  IF v_estado->>'set_updated_at_trigger' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER set_updated_at_trigger;
  END IF;
  IF v_estado->>'trg_aa_pad_sync_status' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_aa_pad_sync_status;
  END IF;
  IF v_estado->>'trg_sync_dimensions_display' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_sync_dimensions_display;
  END IF;

  SELECT count(*) INTO v_mudou
    FROM public._bkp_f4b_pad_tec_20261209200000 b
    JOIN public.produtos_padronizacao s ON s.id = b.padronizacao_id
   WHERE s.tecnica_codigo IS DISTINCT FROM b.tecnica_codigo OR s.tecnica_origem IS DISTINCT FROM b.tecnica_origem;
  RAISE NOTICE 'F4b Prata: % linha(s) reavaliada(s), % com tecnica_codigo/origem diferente', v_n, v_mudou;
END;
$f4b$;

-- ════════ (D) promocao: material do de-para entra no Ouro quando o produto nao tem nenhum ════════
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
$$;


REVOKE ALL ON FUNCTION public.fn_promote_padronizacao(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_promote_padronizacao(uuid) TO service_role;

-- ════════ (E) backfill do material: produtos sem nenhum material e sem trava recebem o do de-para ════════
DO $f4b$
DECLARE
  r      record;
  v_prod integer := 0;
  v_pm   integer := 0;
  v_n    integer;
  v_cat0 uuid[];
  v_dat0 uuid[];
BEGIN
  PERFORM set_config('app.write_source',     'pipeline', true);
  PERFORM set_config('app.bulk_import_mode', 'true',     true);

  FOR r IN
    SELECT s.id AS pad_id, p.id AS product_id, p.organization_id, s.material_type_ids
      FROM public.produtos_padronizacao s
      JOIN public.products p ON p.supplier_id = s.supplier_id AND p.supplier_reference = s.supplier_reference
     WHERE s.material_origem = 'depara' AND s.material_type_ids IS NOT NULL
       AND NOT ('materials' = ANY(COALESCE(p.locked_fields, '{}')))
       AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.product_id = p.id)
     ORDER BY p.id
  LOOP
    INSERT INTO public._bkp_f4b_prod_mat_20261209200000 (product_id, materials, auto_material, updated_at)
    SELECT p.id, p.materials, p.auto_material, p.updated_at FROM public.products p WHERE p.id = r.product_id
    ON CONFLICT (product_id) DO NOTHING;
    -- o gatilho trg_auto_link_eco_material (ja existente) liga categoria/data de ecologia quando o material e eco:
    -- guarda o que ele criar para o rollback desfazer so isso
    v_cat0 := ARRAY(SELECT a.category_id FROM public.product_category_assignments a WHERE a.product_id = r.product_id);
    v_dat0 := ARRAY(SELECT d.commemorative_date_id FROM public.product_commemorative_dates d WHERE d.product_id = r.product_id);

    WITH ins AS (
      INSERT INTO public.product_materials (organization_id, product_id, material_id, part, sort_order, is_active)
      SELECT r.organization_id, r.product_id, u.mid, 'corpo', u.ord::integer, true
        FROM unnest(r.material_type_ids) WITH ORDINALITY AS u(mid, ord)
      ON CONFLICT (product_id, material_id) DO NOTHING
      RETURNING id
    )
    INSERT INTO public._bkp_f4b_pm_criadas_20261209200000 (id, product_id)
    SELECT ins.id, r.product_id FROM ins;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    UPDATE public._bkp_f4b_prod_mat_20261209200000 b
       SET pca_criadas   = ARRAY(SELECT a.category_id FROM public.product_category_assignments a
                                  WHERE a.product_id = r.product_id AND NOT (a.category_id = ANY(v_cat0))),
           datas_criadas = ARRAY(SELECT d.commemorative_date_id FROM public.product_commemorative_dates d
                                  WHERE d.product_id = r.product_id AND NOT (d.commemorative_date_id = ANY(v_dat0)))
     WHERE b.product_id = r.product_id;
    v_pm := v_pm + v_n;
    v_prod := v_prod + 1;
  END LOOP;

  RAISE NOTICE 'F4b material: % produto(s) sem material receberam o do de-para (% vinculo(s) em product_materials)', v_prod, v_pm;
END;
$f4b$;
