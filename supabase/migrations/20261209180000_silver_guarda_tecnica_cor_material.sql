-- Migration: 20261209180000_silver_guarda_tecnica_cor_material
-- Rollback: supabase/rollbacks/20261209180000_rollback.sql
-- Depende de (nesta ordem): 20261208210000 (#4657), 20261208220000 (#4659), 20261208230000 (#4660),
-- 20261208233000 (#4663), 20261208235000 (#4661), 20261209050000 (#4666), 20261209140000 (#4681: categoria
-- decidida na Prata) e 20261209150000 (#4682). A fn_promote_padronizacao que este arquivo substitui e a da
-- 20261209140000; fn_padvar_sync e a da 20260703151305.
--
-- Fase 2 (F2.2) da arquitetura Bronze -> Prata -> Ouro (doc 17): a Prata passa a GUARDAR tecnica de
-- gravacao, material e cor ja no padrao Promo, cada um com a ORIGEM da decisao. Onde cada um e decidido hoje:
--   Cor      JA E decidida na Prata: fn_padvar_sync -> fn_match_canonical_color grava produtos_padronizacao_
--            variantes.color_id e a promocao (fn_promote_variants_of_parent) so copia para product_variants.
--            Nada a mover; falta so a origem -> coluna color_origem (regra | fornecedor | humano | legado).
--   Tecnica  Nenhuma rotina traduz o texto do fornecedor (LAS1, "Transfer", "4 cm x 4 cm") para
--            tecnicas_gravacao.codigo; os codigos Promo do Ouro (LASER...) vieram de fora da esteira e ficaram
--            presos por trava (products.locked_fields). Colunas novas na Prata: tecnica_codigo (FK
--            tecnicas_gravacao), tecnica_origem (humano | depara | fornecedor), tecnica_decidida_em.
--   Material O Ouro guarda em product_materials (e products.materials, por gatilho); quem liga sao os extratores
--            do Ouro (nome do produto, Bronze), nunca a promocao. Colunas novas na Prata: material_type_ids
--            (uuid[] de material_types), material_origem (humano | regra | depara), material_decidido_em.
-- Duas decisoras novas (mesmo molde de fn_padronizacao_decidir_categoria, #4681), chamadas pela promocao:
--   fn_padronizacao_decidir_tecnica(uuid)  travada no produto -> o codigo que o produto ja tem (humano);
--       escolha feita na Prata vale como esta; senao de-para do fornecedor em supplier_value_mappings
--       (field_type='technique', destino VALIDADO em tecnicas_gravacao: hoje nenhum dos 42 e valido, entao o
--       de-para e inerte ate alguem cadastrar destino valido); senao texto do fornecedor que ja e um codigo
--       Promo (fornecedor). Texto que nao e codigo fica sem codigo e segue como hoje (a promocao copia o texto).
--   fn_padronizacao_decidir_material(uuid)  travado no produto ou ja ligado no Ouro -> os vinculos que o Ouro
--       tem (humano | regra); escolha feita na Prata vale como esta; sem vinculo no Ouro -> nomes da Prata pelo
--       dicionario do fornecedor (supplier_materials -> material_equivalences) ou pelo nome do tipo (depara).
-- A promocao copia: engraving_type = COALESCE(tecnica_codigo, texto do fornecedor, atual) (travado no produto
-- continua sem ser sobrescrito) e, de material, so a escolha HUMANA da Prata, inserindo o que falta em
-- product_materials (nunca troca nem tira vinculo). Por isso o Ouro fica igual ao de hoje: tecnica_codigo so
-- difere do texto do fornecedor quando ha de-para valido (nenhum hoje) e a origem humano so aparece quando
-- uma pessoa escolhe na Prata (nenhuma hoje). O de-para de tecnica e a copia automatica do material
-- (depara/regra) ficam para o proximo passo, porque mudariam o Ouro (numeros na PR).
-- Backfill: roda as decisoras nas linhas existentes e marca color_origem nas variantes, com os gatilhos de
-- updated_at/status/dimensoes desligados so durante o preenchimento (estado restaurado). Nada e apagado; so
-- colunas novas.

ALTER TABLE public.produtos_padronizacao
  ADD COLUMN IF NOT EXISTS tecnica_codigo      varchar(30) REFERENCES public.tecnicas_gravacao(codigo),
  ADD COLUMN IF NOT EXISTS tecnica_origem      text,
  ADD COLUMN IF NOT EXISTS tecnica_decidida_em timestamptz,
  ADD COLUMN IF NOT EXISTS material_type_ids   uuid[],
  ADD COLUMN IF NOT EXISTS material_origem     text,
  ADD COLUMN IF NOT EXISTS material_decidido_em timestamptz;

ALTER TABLE public.produtos_padronizacao_variantes
  ADD COLUMN IF NOT EXISTS color_origem text;

ALTER TABLE public.produtos_padronizacao
  ADD CONSTRAINT chk_pad_tecnica_origem
    CHECK (tecnica_origem IS NULL OR tecnica_origem IN ('humano', 'depara', 'fornecedor')),
  ADD CONSTRAINT chk_pad_tecnica_com_origem
    CHECK (tecnica_codigo IS NULL OR tecnica_origem IS NOT NULL),
  ADD CONSTRAINT chk_pad_material_origem
    CHECK (material_origem IS NULL OR material_origem IN ('humano', 'regra', 'depara')),
  ADD CONSTRAINT chk_pad_material_com_origem
    CHECK (material_type_ids IS NULL OR material_origem IS NOT NULL);

ALTER TABLE public.produtos_padronizacao_variantes
  ADD CONSTRAINT chk_padvar_color_origem
    CHECK (color_origem IS NULL OR color_origem IN ('regra', 'fornecedor', 'humano', 'legado'));

COMMENT ON COLUMN public.produtos_padronizacao.tecnica_codigo IS
  'Tecnica de gravacao ja no padrao Promo (tecnicas_gravacao.codigo) (F2.2). Nulo = texto do fornecedor ainda nao traduzido. A promocao copia para products.engraving_type.';
COMMENT ON COLUMN public.produtos_padronizacao.tecnica_origem IS
  'De onde veio tecnica_codigo: humano (travada no produto ou escolhida na Prata), depara (supplier_value_mappings technique com destino valido) ou fornecedor (o texto do fornecedor ja e um codigo Promo).';
COMMENT ON COLUMN public.produtos_padronizacao.tecnica_decidida_em IS
  'Quando tecnica_codigo/tecnica_origem mudaram pela ultima vez.';
COMMENT ON COLUMN public.produtos_padronizacao.material_type_ids IS
  'Tipos de material (material_types.id) ja decididos para o produto (F2.2). So a escolha humana (material_origem = humano) e copiada para product_materials pela promocao.';
COMMENT ON COLUMN public.produtos_padronizacao.material_origem IS
  'De onde veio material_type_ids: humano (travado no produto ou escolhido na Prata), regra (vinculos que o Ouro ja tem, ligados pelos extratores) ou depara (nomes da Prata pelo dicionario do fornecedor ou pelo nome do tipo).';
COMMENT ON COLUMN public.produtos_padronizacao.material_decidido_em IS
  'Quando material_type_ids/material_origem mudaram pela ultima vez.';
COMMENT ON COLUMN public.produtos_padronizacao_variantes.color_origem IS
  'De onde veio color_id (F2.2): regra (fn_match_canonical_color no gatilho), fornecedor (id veio na carga), humano (trocado depois sem passar pela regra) ou legado (ja existia antes do registro de origem e a regra de hoje daria outro valor).';

-- Quem muda tecnica_codigo / material_type_ids na Prata sem passar pela decisora esta escolhendo a mao: vira
-- origem 'humano'. Limpar (nulo, ou vazio no material) devolve a decisao para a regra.
CREATE OR REPLACE FUNCTION public.fn_pad_tecnica_escolha_humana()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF current_setting('app.tecnica_decisor', true) = 'on' THEN
    RETURN NEW;                                   -- veio da fn_padronizacao_decidir_tecnica
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.tecnica_codigo IS NOT DISTINCT FROM OLD.tecnica_codigo THEN
    RETURN NEW;
  END IF;
  IF NEW.tecnica_codigo IS NULL THEN
    NEW.tecnica_origem := NULL;
    NEW.tecnica_decidida_em := NULL;
    RETURN NEW;
  END IF;
  IF NEW.tecnica_origem IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.tecnica_origem IS NOT DISTINCT FROM OLD.tecnica_origem) THEN
    NEW.tecnica_origem := 'humano';
  END IF;
  NEW.tecnica_decidida_em := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_pad_material_escolha_humana()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF current_setting('app.material_decisor', true) = 'on' THEN
    RETURN NEW;                                   -- veio da fn_padronizacao_decidir_material
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.material_type_ids IS NOT DISTINCT FROM OLD.material_type_ids THEN
    RETURN NEW;
  END IF;
  IF NEW.material_type_ids IS NOT NULL AND cardinality(NEW.material_type_ids) = 0 THEN
    NEW.material_type_ids := NULL;                -- vazio = devolver a decisao para a regra
  END IF;
  IF NEW.material_type_ids IS NULL THEN
    NEW.material_origem := NULL;
    NEW.material_decidido_em := NULL;
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.material_type_ids) AS m(id)
              WHERE m.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.material_types t WHERE t.id = m.id)) THEN
    RAISE EXCEPTION 'material_type_ids tem id que nao existe em material_types' USING ERRCODE = '23503';
  END IF;
  IF NEW.material_origem IS NULL
     OR (TG_OP = 'UPDATE' AND NEW.material_origem IS NOT DISTINCT FROM OLD.material_origem) THEN
    NEW.material_origem := 'humano';
  END IF;
  NEW.material_decidido_em := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pad_tecnica_escolha_humana ON public.produtos_padronizacao;
CREATE TRIGGER trg_pad_tecnica_escolha_humana
  BEFORE INSERT OR UPDATE OF tecnica_codigo ON public.produtos_padronizacao
  FOR EACH ROW EXECUTE FUNCTION public.fn_pad_tecnica_escolha_humana();

DROP TRIGGER IF EXISTS trg_pad_material_escolha_humana ON public.produtos_padronizacao;
CREATE TRIGGER trg_pad_material_escolha_humana
  BEFORE INSERT OR UPDATE OF material_type_ids ON public.produtos_padronizacao
  FOR EACH ROW EXECUTE FUNCTION public.fn_pad_material_escolha_humana();

REVOKE ALL ON FUNCTION public.fn_pad_tecnica_escolha_humana() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_pad_material_escolha_humana() FROM PUBLIC, anon, authenticated;

-- Tecnica: decide o codigo Promo da linha da Prata e grava codigo/origem/data. Devolve o codigo (ou nulo).
CREATE OR REPLACE FUNCTION public.fn_padronizacao_decidir_tecnica(p_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_locked text[];
  v_gold   text;
  v_cod    text := NULL;
  v_origem text := NULL;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT locked_fields, engraving_type INTO v_locked, v_gold
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  v_locked := COALESCE(v_locked, '{}');

  IF 'engraving_type' = ANY(v_locked) THEN
    -- trava humana no produto: a tecnica e a que ele ja tem; a promocao nao a sobrescreve. So conta como
    -- codigo Promo se existir em tecnicas_gravacao (o resto do que esta travado fica so no Ouro).
    SELECT t.codigo INTO v_cod FROM public.tecnicas_gravacao t WHERE t.codigo = v_gold;
    IF v_cod IS NOT NULL THEN
      v_origem := 'humano';
    END IF;
  ELSIF s.tecnica_origem = 'humano' AND s.tecnica_codigo IS NOT NULL THEN
    RETURN s.tecnica_codigo;                      -- escolha feita na propria Prata: vale como esta
  ELSE
    -- de-para do fornecedor: so vale se o destino existir em tecnicas_gravacao
    SELECT t.codigo INTO v_cod
      FROM public.supplier_value_mappings m
      JOIN public.tecnicas_gravacao t ON t.codigo = m.target_value
     WHERE m.supplier_id = s.supplier_id AND m.field_type = 'technique' AND m.is_active
       AND lower(btrim(m.source_value)) = lower(btrim(s.engraving_type))
     ORDER BY m.sort_order NULLS LAST, m.id
     LIMIT 1;
    IF v_cod IS NOT NULL THEN
      v_origem := 'depara';
    ELSE
      -- o texto do fornecedor ja e um codigo Promo
      SELECT t.codigo INTO v_cod FROM public.tecnicas_gravacao t WHERE t.codigo = s.engraving_type;
      IF v_cod IS NOT NULL THEN
        v_origem := 'fornecedor';
      END IF;
    END IF;
  END IF;

  IF s.tecnica_codigo IS DISTINCT FROM v_cod OR s.tecnica_origem IS DISTINCT FROM v_origem THEN
    PERFORM set_config('app.tecnica_decisor', 'on', true);
    UPDATE public.produtos_padronizacao
       SET tecnica_codigo      = v_cod,
           tecnica_origem      = v_origem,
           tecnica_decidida_em = CASE WHEN v_cod IS NULL THEN NULL ELSE now() END
     WHERE id = p_id;
    PERFORM set_config('app.tecnica_decisor', 'off', true);
  END IF;

  RETURN v_cod;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_padronizacao_decidir_tecnica(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_padronizacao_decidir_tecnica(uuid) TO service_role;

-- Material: decide os tipos de material da linha da Prata e grava ids/origem/data. Devolve os ids (ou nulo).
CREATE OR REPLACE FUNCTION public.fn_padronizacao_decidir_material(p_id uuid)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  s        public.produtos_padronizacao%ROWTYPE;
  v_pid    uuid;
  v_locked text[];
  v_gold   uuid[] := '{}';
  v_ids    uuid[] := NULL;
  v_origem text   := NULL;
BEGIN
  SELECT * INTO s FROM public.produtos_padronizacao WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT id, locked_fields INTO v_pid, v_locked
  FROM public.products
  WHERE supplier_id = s.supplier_id AND supplier_reference = s.supplier_reference;

  v_locked := COALESCE(v_locked, '{}');

  IF v_pid IS NOT NULL THEN
    v_gold := ARRAY(SELECT pm.material_id FROM public.product_materials pm
                     WHERE pm.product_id = v_pid AND pm.is_active
                     ORDER BY pm.sort_order NULLS LAST, pm.created_at, pm.material_id);
  END IF;

  IF 'materials' = ANY(v_locked) THEN
    -- trava humana no produto: os vinculos sao os que ele ja tem; a promocao nao mexe
    IF cardinality(v_gold) > 0 THEN
      v_ids := v_gold;
      v_origem := 'humano';
    END IF;
  ELSIF s.material_origem = 'humano' AND s.material_type_ids IS NOT NULL THEN
    RETURN s.material_type_ids;                   -- escolha feita na propria Prata: vale como esta
  ELSIF cardinality(v_gold) > 0 THEN
    v_ids := v_gold;                              -- o Ouro ja liga (extratores): a Prata guarda o que ficou
    v_origem := 'regra';
  ELSIF jsonb_typeof(s.materials) = 'array' THEN
    -- sem vinculo no Ouro: nomes da Prata pelo dicionario do fornecedor (a mesma ligacao de
    -- fn_link_product_materials) ou pelo nome do tipo
    SELECT array_agg(r.tid ORDER BY r.ord) INTO v_ids
      FROM (
        SELECT DISTINCT ON (x.tid) x.tid, x.ord
          FROM (
            SELECT COALESCE(
                     (SELECT me.promo_type_id
                        FROM public.supplier_materials sm
                        JOIN public.material_equivalences me ON me.supplier_material_id = sm.id
                       WHERE sm.supplier_id = s.supplier_id
                         AND lower(btrim(sm.api_material_name)) = lower(btrim(n.nome))
                         AND me.promo_type_id IS NOT NULL
                       ORDER BY me.confidence_score DESC NULLS LAST, me.id
                       LIMIT 1),
                     (SELECT mt.id FROM public.material_types mt
                       WHERE lower(btrim(mt.name)) = lower(btrim(n.nome)) AND mt.is_active
                       ORDER BY mt.id
                       LIMIT 1)
                   ) AS tid,
                   n.ord
              FROM jsonb_array_elements_text(s.materials) WITH ORDINALITY AS n(nome, ord)
          ) x
         WHERE x.tid IS NOT NULL
         ORDER BY x.tid, x.ord
      ) r;
    IF v_ids IS NOT NULL THEN
      v_origem := 'depara';
    END IF;
  END IF;

  IF s.material_type_ids IS DISTINCT FROM v_ids OR s.material_origem IS DISTINCT FROM v_origem THEN
    PERFORM set_config('app.material_decisor', 'on', true);
    UPDATE public.produtos_padronizacao
       SET material_type_ids    = v_ids,
           material_origem      = v_origem,
           material_decidido_em = CASE WHEN v_ids IS NULL THEN NULL ELSE now() END
     WHERE id = p_id;
    PERFORM set_config('app.material_decisor', 'off', true);
  END IF;

  RETURN v_ids;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_padronizacao_decidir_material(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_padronizacao_decidir_material(uuid) TO service_role;

-- Cor: a decisao ja era da Prata (color_id pelo gatilho). So registra a origem; a regra nao muda.
-- Corpo da 20260703151305 + as linhas de color_origem.
CREATE OR REPLACE FUNCTION public.fn_padvar_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
    -- F2.2: origem da cor. Resolvida pela regra acima -> 'regra'; sem resolver -> sem origem.
    NEW.color_origem := CASE WHEN NEW.color_id IS NULL THEN NULL ELSE 'regra' END;
  ELSIF TG_OP = 'INSERT' OR NEW.color_id IS DISTINCT FROM OLD.color_id THEN
    -- F2.2: o id veio pronto (a carga fn_standardize_variant ja chama a mesma regra). Igual ao que a regra
    -- de hoje da -> 'regra'; diferente na carga -> 'fornecedor'; trocado depois sem declarar a origem -> 'humano'.
    IF NEW.color_id IS NOT DISTINCT FROM public.fn_match_canonical_color(NEW.color_name, NEW.color_hex) THEN
      NEW.color_origem := 'regra';
    ELSIF TG_OP = 'INSERT' THEN
      NEW.color_origem := COALESCE(NEW.color_origem, 'fornecedor');
    ELSIF NEW.color_origem IS NOT DISTINCT FROM OLD.color_origem THEN
      NEW.color_origem := 'humano';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- A promocao: o corpo da 20261209140000 com a tecnica e o material.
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

-- Backfill: o que a regra de hoje daria para cada linha. Os gatilhos que disparam em qualquer UPDATE
-- (updated_at, status, dimensoes) ficam desligados so durante o preenchimento, para nao mexer em updated_at
-- (a idade da linha e informacao) nem em outra coluna; o estado deles e restaurado.
DO $$
DECLARE
  r        record;
  v_estado jsonb;
  v_estv   jsonb;
  v_n      integer := 0;
  v_tec    integer;
  v_mat    integer;
  v_cor    integer;
  v_leg    integer;
BEGIN
  SELECT jsonb_object_agg(tgname, tgenabled::text) INTO v_estado
    FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao'::regclass
     AND tgname IN ('set_updated_at_trigger', 'trg_aa_pad_sync_status', 'trg_sync_dimensions_display');
  SELECT jsonb_object_agg(tgname, tgenabled::text) INTO v_estv
    FROM pg_trigger
   WHERE tgrelid = 'public.produtos_padronizacao_variantes'::regclass
     AND tgname = 'set_updated_at_trigger';

  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER set_updated_at_trigger;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_aa_pad_sync_status;
  ALTER TABLE public.produtos_padronizacao DISABLE TRIGGER trg_sync_dimensions_display;
  ALTER TABLE public.produtos_padronizacao_variantes DISABLE TRIGGER set_updated_at_trigger;

  FOR r IN SELECT id FROM public.produtos_padronizacao ORDER BY id LOOP
    PERFORM public.fn_padronizacao_decidir_tecnica(r.id);
    PERFORM public.fn_padronizacao_decidir_material(r.id);
    v_n := v_n + 1;
  END LOOP;

  -- cor: a regra de hoje (fn_match_canonical_color) da o mesmo id -> regra; senao, id que ja existia -> legado
  UPDATE public.produtos_padronizacao_variantes
     SET color_origem = CASE WHEN color_id IS NOT DISTINCT FROM public.fn_match_canonical_color(color_name, color_hex)
                             THEN 'regra' ELSE 'legado' END
   WHERE color_id IS NOT NULL AND color_origem IS NULL;

  IF v_estado->>'set_updated_at_trigger' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER set_updated_at_trigger;
  END IF;
  IF v_estado->>'trg_aa_pad_sync_status' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_aa_pad_sync_status;
  END IF;
  IF v_estado->>'trg_sync_dimensions_display' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao ENABLE TRIGGER trg_sync_dimensions_display;
  END IF;
  IF v_estv->>'set_updated_at_trigger' <> 'D' THEN
    ALTER TABLE public.produtos_padronizacao_variantes ENABLE TRIGGER set_updated_at_trigger;
  END IF;

  SELECT count(*) INTO v_tec FROM public.produtos_padronizacao WHERE tecnica_codigo IS NOT NULL;
  SELECT count(*) INTO v_mat FROM public.produtos_padronizacao WHERE material_type_ids IS NOT NULL;
  SELECT count(*) FILTER (WHERE color_origem IS NOT NULL), count(*) FILTER (WHERE color_origem = 'legado')
    INTO v_cor, v_leg FROM public.produtos_padronizacao_variantes;
  RAISE NOTICE 'Prata: % linhas decididas; tecnica em %, material em %; cor com origem em % variantes (% legado)',
    v_n, v_tec, v_mat, v_cor, v_leg;
END;
$$;
