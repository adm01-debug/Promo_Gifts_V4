-- Migration: 20261206233000_modelo_squeeze_garrafas
-- Rollback: supabase/rollbacks/20261206233000_rollback.sql
--
-- Modelo aprovado de Squeeze | Garrafas (item 6 do plano). Um modelo só; o material do corpo
-- da garrafa escolhe a técnica (R9.3). Aprovado pelo dono em 04/12/2026 (tabela final,
-- 02-MODELOS-DE-GRAVACAO.md) e 06/12/2026 (13-O-QUE-FOI-DEFINIDO.md, seção 10).
--
-- 1. O modelo por categoria (20261205190000) passa a aceitar, em cada técnica:
--    - materiais: slugs de tipo ou de grupo de material do corpo (NULL = qualquer material);
--    - requisito: marca do produto exigida (corpo_cilindrico, preparado_sublimacao, parede_simples);
--    - min_quantidade: quantidade mínima da técnica (R8d; Heat Transfer >= 5.000).
-- 2. Marcas por produto em public.product_print_attributes:
--    - corpo_cilindrico: gira na máquina; libera UV 360° e Serigrafia UV cilíndrica no plástico
--      (dono, 06/12). Começa em "não"; a produção marca (04-SQUEEZE-PLASTICO-360.md);
--    - preparado_sublimacao: começa em "sim" quando o texto do produto fala em sublimação (R9.8);
--    - parede: simples / dupla / a_confirmar. "dupla" quando o texto diz parede dupla; o resto
--      começa "a_confirmar". Decalque em borossilicato só com parede simples (dono, 06/12).
-- 3. Semeia o modelo de Squeeze | Garrafas (Lado A, Lado B: 6 x 12 cm; 360°: 20 x 12 cm).
-- 4. Reaplica o modelo nas garrafas ativas da categoria (as técnicas de hoje são cópia
--    automática: perfil "metal" ou "plástico", 02-MODELOS-DE-GRAVACAO.md). Nada é apagado:
--    técnica fora do modelo fica is_active = false; cópia em public._bkp_gravacao_squeeze_20261206.
-- Técnica com tabela desligada aparece como "a confirmar com a produção" (20261205180000).

-- 1. Condições por técnica no modelo ---------------------------------------------------------
ALTER TABLE public.category_area_techniques
  ADD COLUMN materiais text[],
  ADD COLUMN requisito text CHECK (requisito IN ('corpo_cilindrico', 'preparado_sublimacao', 'parede_simples')),
  ADD COLUMN min_quantidade integer CHECK (min_quantidade IS NULL OR min_quantidade > 0);
COMMENT ON COLUMN public.category_area_techniques.materiais IS
  'Slugs de tipo ou de grupo de material do corpo do produto em que a técnica vale (NULL = qualquer).';
COMMENT ON COLUMN public.category_area_techniques.requisito IS
  'Marca do produto (product_print_attributes) exigida para a técnica valer.';
COMMENT ON COLUMN public.category_area_techniques.min_quantidade IS
  'Quantidade mínima da técnica (R8d). Ex.: Heat Transfer em plástico a partir de 5.000.';

-- A mesma tabela pode valer em dois materiais com condições diferentes (ex.: decalque no vidro
-- comum sem requisito e no borossilicato só com parede simples).
ALTER TABLE public.category_area_techniques DROP CONSTRAINT uq_category_area_techniques;
CREATE UNIQUE INDEX uq_category_area_techniques
  ON public.category_area_techniques (category_print_area_id, tabela_preco_id,
                                      COALESCE(materiais, '{}'::text[]), COALESCE(requisito, ''));

-- 2. Marcas por produto --------------------------------------------------------------------
CREATE TABLE public.product_print_attributes (
  product_id           uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  corpo_cilindrico     boolean NOT NULL DEFAULT false,
  preparado_sublimacao boolean NOT NULL DEFAULT false,
  parede               text NOT NULL DEFAULT 'a_confirmar' CHECK (parede IN ('simples', 'dupla', 'a_confirmar')),
  origem               text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  updated_by           uuid,
  deleted_at           timestamptz
);
COMMENT ON TABLE public.product_print_attributes IS
  'Marcas do produto que liberam técnicas do modelo da categoria: corpo cilíndrico (gira na máquina), preparado para sublimação e tipo de parede.';

CREATE INDEX idx_product_print_attributes_ativos ON public.product_print_attributes (product_id)
  WHERE deleted_at IS NULL;

CREATE TRIGGER trg_product_print_attributes_updated_at BEFORE UPDATE ON public.product_print_attributes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.product_print_attributes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_print_attributes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.product_print_attributes TO authenticated;
GRANT ALL ON public.product_print_attributes TO service_role;
CREATE POLICY ppa_select_auth ON public.product_print_attributes FOR SELECT TO authenticated
  USING (true);
CREATE POLICY ppa_admin_insert ON public.product_print_attributes FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY ppa_admin_update ON public.product_print_attributes FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY ppa_all_service ON public.product_print_attributes TO service_role USING (true) WITH CHECK (true);

-- 3. Material do corpo e técnicas do modelo que valem para o produto --------------------------
CREATE OR REPLACE FUNCTION public.fn_product_body_material(p_product_id uuid)
 RETURNS TABLE(type_slug text, group_slug text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT mt.slug::text, mg.slug::text
    FROM public.product_materials pm
    JOIN public.material_types mt ON mt.id = pm.material_id
    LEFT JOIN public.material_groups mg ON mg.id = mt.group_id
   WHERE pm.product_id = p_product_id AND COALESCE(pm.is_active, true)
   ORDER BY (pm.part = 'corpo') DESC NULLS LAST, pm.sort_order NULLS LAST, pm.created_at
   LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.fn_product_body_material(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_product_body_material(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.fn_category_template_for_product(p_product_id uuid, p_model_category uuid)
 RETURNS TABLE(tabela_preco_id uuid, location_code text, location_name text, location_order integer,
               max_width numeric, max_height numeric, is_curved boolean, shape text,
               technique_order integer, min_quantidade integer)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH mat AS (SELECT * FROM public.fn_product_body_material(p_product_id)),
       attr AS (SELECT a.* FROM public.product_print_attributes a WHERE a.product_id = p_product_id AND a.deleted_at IS NULL)
  SELECT cat.tabela_preco_id, cpa.location_code, cpa.location_name, cpa.location_order,
         COALESCE(cat.max_width, cpa.max_width), COALESCE(cat.max_height, cpa.max_height),
         cpa.is_curved, cpa.shape, cat.technique_order, cat.min_quantidade
    FROM public.category_print_areas cpa
    JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
   WHERE cpa.category_id = p_model_category
     AND cpa.ativo AND cpa.deleted_at IS NULL AND cat.ativo AND cat.deleted_at IS NULL
     AND (cat.materiais IS NULL
          OR EXISTS (SELECT 1 FROM mat WHERE mat.type_slug = ANY (cat.materiais) OR mat.group_slug = ANY (cat.materiais)))
     AND (cat.requisito IS NULL
          OR (cat.requisito = 'corpo_cilindrico' AND EXISTS (SELECT 1 FROM attr WHERE attr.corpo_cilindrico))
          OR (cat.requisito = 'preparado_sublimacao' AND EXISTS (SELECT 1 FROM attr WHERE attr.preparado_sublimacao))
          OR (cat.requisito = 'parede_simples' AND EXISTS (SELECT 1 FROM attr WHERE attr.parede = 'simples')));
$function$;
REVOKE ALL ON FUNCTION public.fn_category_template_for_product(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_category_template_for_product(uuid, uuid) TO authenticated, service_role;

-- Produto novo sem técnica: o modelo da categoria agora respeita material e marcas.
CREATE OR REPLACE FUNCTION public.fn_apply_print_profiles(p_limit integer DEFAULT 200, p_dry_run boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_applied  integer := 0;
  v_areas    integer := 0;
  v_skipped  integer := 0;
  v_prod     RECORD;
  v_template uuid;
  v_conf     numeric;
  v_n        integer;
  v_model_cat uuid;
  v_por_modelo integer := 0;
  v_sem_tecnica_no_modelo integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Acesso negado: requer perfil admin ou superior';
  END IF;

  FOR v_prod IN
    SELECT p.id, p.category_id
    FROM public.products p
    WHERE p.is_active
      AND p.category_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.print_area_techniques pat WHERE pat.product_id = p.id)
    ORDER BY p.created_at DESC
    LIMIT p_limit
  LOOP
    -- R9.1/R9.2: categoria (ou categoria-mãe) com modelo aprovado usa o modelo, filtrado pelo
    -- material do corpo e pelas marcas do produto; a inferência fica para quem não tem modelo.
    v_model_cat := public.fn_category_print_template_category(v_prod.category_id);
    IF v_model_cat IS NOT NULL THEN
      SELECT count(*) INTO v_n FROM public.fn_category_template_for_product(v_prod.id, v_model_cat);
      IF v_n = 0 THEN
        -- material sem técnica no modelo: fica para a lista "gravação a configurar" (R9.6)
        v_sem_tecnica_no_modelo := v_sem_tecnica_no_modelo + 1;
        CONTINUE;
      END IF;
      IF NOT p_dry_run THEN
        INSERT INTO public.print_area_techniques
          (product_id, tabela_preco_id, location_code, location_name, location_order,
           max_width, max_height, is_curved, shape, technique_order, is_active, notes)
        SELECT v_prod.id, t.tabela_preco_id, t.location_code, t.location_name, t.location_order,
               t.max_width, t.max_height, t.is_curved, t.shape, t.technique_order, true,
               'modelo_categoria v2 (cat='||v_model_cat||')'
               || CASE WHEN t.min_quantidade IS NOT NULL THEN ' · mín. '||t.min_quantidade||' un.' ELSE '' END
        FROM public.fn_category_template_for_product(v_prod.id, v_model_cat) t;
      END IF;
      v_applied := v_applied + 1;
      v_por_modelo := v_por_modelo + 1;
      CONTINUE;
    END IF;

    -- perfil da categoria: fingerprint modal + produto exemplar (template) + confiança
    WITH fp AS (
      SELECT pat.product_id,
             string_agg(DISTINCT pat.location_code||'|'||pat.tabela_preco_id::text, ';'
                        ORDER BY pat.location_code||'|'||pat.tabela_preco_id::text) AS f
      FROM public.print_area_techniques pat
      JOIN public.products px ON px.id = pat.product_id
      WHERE px.category_id = v_prod.category_id AND pat.is_active
      GROUP BY pat.product_id
    ),
    modal AS (
      SELECT f, count(*) AS n_modal, sum(count(*)) OVER () AS n_total
      FROM fp GROUP BY f ORDER BY count(*) DESC LIMIT 1
    )
    SELECT (SELECT fp.product_id FROM fp JOIN modal m ON fp.f = m.f LIMIT 1),
           m.n_modal::numeric / NULLIF(m.n_total,0), m.n_total::integer
      INTO v_template, v_conf, v_n
    FROM modal m;

    IF v_template IS NULL OR v_n IS NULL OR v_n < 3 OR v_conf IS NULL OR v_conf < 0.60 THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    IF NOT p_dry_run THEN
      INSERT INTO public.print_area_techniques
        (product_id, tabela_preco_id, location_code, location_name, location_order,
         max_width, max_height, is_curved, shape, technique_order, is_active, notes)
      SELECT v_prod.id, t.tabela_preco_id, t.location_code, t.location_name, t.location_order,
             t.max_width, t.max_height, t.is_curved, t.shape, t.technique_order, true,
             'profile_inference v1 (cat='||v_prod.category_id||', conf='||round(v_conf*100)||'%, n='||v_n||')'
      FROM public.print_area_techniques t
      WHERE t.product_id = v_template AND t.is_active;
      GET DIAGNOSTICS v_areas = ROW_COUNT;
    ELSE
      SELECT count(*) INTO v_areas FROM public.print_area_techniques t
      WHERE t.product_id = v_template AND t.is_active;
    END IF;

    v_applied := v_applied + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'dry_run', p_dry_run,
    'produtos_processados', v_applied + v_skipped + v_sem_tecnica_no_modelo,
    'produtos_aplicados', v_applied, 'produtos_pelo_modelo_da_categoria', v_por_modelo,
    'produtos_sem_tecnica_no_modelo', v_sem_tecnica_no_modelo,
    'produtos_sem_perfil_confiavel', v_skipped);
END;
$function$;

-- 4. Modelo de Squeeze | Garrafas ----------------------------------------------------------
-- Só semeia onde a categoria existe (o replay do E40 roda num banco só com schema).
INSERT INTO public.category_print_areas (category_id, location_code, location_name, location_order, max_width, max_height, is_curved, shape, notes)
SELECT v.* FROM (VALUES
  ('9b763494-a404-40a4-b5cd-f8888595046f'::uuid, 'LADO-A', 'Lado A', 1, 6.00, 12.00, true, 'rectangle', 'Modelo aprovado pelo dono em 04/12/2026 e 06/12/2026'),
  ('9b763494-a404-40a4-b5cd-f8888595046f'::uuid, 'LADO-B', 'Lado B', 2, 6.00, 12.00, true, 'rectangle', 'Modelo aprovado pelo dono em 04/12/2026 e 06/12/2026'),
  ('9b763494-a404-40a4-b5cd-f8888595046f'::uuid, '360', '360° (volta inteira)', 3, 20.00, 12.00, true, 'rectangle', 'Modelo aprovado pelo dono em 04/12/2026 e 06/12/2026')
) AS v(category_id, location_code, location_name, location_order, max_width, max_height, is_curved, shape, notes)
WHERE EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v.category_id);

-- (local, tabela, ordem, materiais, requisito, mínimo)
INSERT INTO public.category_area_techniques (category_print_area_id, tabela_preco_id, technique_order, materiais, requisito, min_quantidade)
SELECT cpa.id, t.id, v.ordem, v.materiais, v.requisito, v.minimo
FROM (VALUES
  -- metal: Laser Fiber, UV Digital, Serigrafia UV cilíndrica, Tampografia; 360° em todo metal
  ('LADOS', 'FIBER-PL-01',   1, ARRAY['metais'], NULL, NULL::integer),
  ('LADOS', 'UVDIG-PL-01',   2, ARRAY['metais'], NULL, NULL),
  ('LADOS', 'SERIUV-CIL-01', 3, ARRAY['metais'], NULL, NULL),
  ('LADOS', 'TAMPO-MT-01',   4, ARRAY['metais'], NULL, NULL),
  ('360',   'FIBER-CIL-01',  1, ARRAY['metais'], NULL, NULL),
  ('360',   'UVDIG-CIL-01',  2, ARRAY['metais'], NULL, NULL),
  ('360',   'UVDIG-CIL-02',  3, ARRAY['metais'], NULL, NULL),
  ('360',   'SERIUV-CIL-02', 4, ARRAY['metais'], NULL, NULL),
  -- plástico (rígidos e flexíveis, menos silicone): cilíndrico e 360° só com corpo cilíndrico;
  -- Heat Transfer a partir de 5.000
  ('LADOS', 'TAMPO-PL-01',   1, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], NULL, NULL),
  ('LADOS', 'UVDIG-PL-02',   2, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], NULL, NULL),
  ('LADOS', 'SERIUV-CIL-03', 3, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], 'corpo_cilindrico', NULL),
  ('LADOS', 'HT-PL-01',      4, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], NULL, 5000),
  ('360',   'UVDIG-CIL-03',  1, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], 'corpo_cilindrico', NULL),
  ('360',   'UVDIG-CIL-04',  2, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], 'corpo_cilindrico', NULL),
  ('360',   'SERIUV-CIL-04', 3, ARRAY['plasticos|rigidos','plastico-pet','plastico-rpet','poe','polietileno-de-baixa-densidade-linear-pebdl-pe','polietileno-de-baixa-densidade-pebd-pe','pvc-flexivel'], 'corpo_cilindrico', NULL),
  -- vidro comum: Laser UV, Decalque, Serigrafia epóxi, Jato de areia
  ('LADOS', 'LUV-PL-01',        1, ARRAY['vidro'], NULL, NULL),
  ('LADOS', 'DECAL-VIDR-01',    2, ARRAY['vidro'], NULL, NULL),
  ('LADOS', 'SERIEPOXI-PL-01',  3, ARRAY['vidro'], NULL, NULL),
  ('LADOS', 'JATO-PL-01',       4, ARRAY['vidro'], NULL, NULL),
  ('360',   'LUV-ROT-01',       1, ARRAY['vidro'], NULL, NULL),
  ('360',   'DECAL-VIDR-01',    2, ARRAY['vidro'], NULL, NULL),
  ('360',   'SERIEPOXI-CIL-01', 3, ARRAY['vidro'], NULL, NULL),
  ('360',   'JATO-CIL-01',      4, ARRAY['vidro'], NULL, NULL),
  -- borossilicato: as mesmas, decalque só em parede simples (dono, 06/12)
  ('LADOS', 'LUV-PL-01',        1, ARRAY['vidro-borossilicado'], NULL, NULL),
  ('LADOS', 'DECAL-VIDR-01',    2, ARRAY['vidro-borossilicado'], 'parede_simples', NULL),
  ('LADOS', 'SERIEPOXI-PL-01',  3, ARRAY['vidro-borossilicado'], NULL, NULL),
  ('LADOS', 'JATO-PL-01',       4, ARRAY['vidro-borossilicado'], NULL, NULL),
  ('360',   'LUV-ROT-01',       1, ARRAY['vidro-borossilicado'], NULL, NULL),
  ('360',   'DECAL-VIDR-01',    2, ARRAY['vidro-borossilicado'], 'parede_simples', NULL),
  ('360',   'SERIEPOXI-CIL-01', 3, ARRAY['vidro-borossilicado'], NULL, NULL),
  ('360',   'JATO-CIL-01',      4, ARRAY['vidro-borossilicado'], NULL, NULL),
  -- cerâmica: Serigrafia e Decalque (dono, 06/12)
  ('LADOS', 'SERI-CER-01',   1, ARRAY['ceramicas|e|porcelanas'], NULL, NULL),
  ('LADOS', 'DECAL-PORC-01', 2, ARRAY['ceramicas|e|porcelanas'], NULL, NULL),
  -- bambu / madeira: Laser CO2 e Serigrafia (dono, 06/12)
  ('LADOS', 'CO2-PL-01',     1, ARRAY['madeiras|e|derivados'], NULL, NULL),
  ('LADOS', 'SERI-MAD-01',   2, ARRAY['madeiras|e|derivados'], NULL, NULL),
  -- silicone: Serigrafia com tinta especial ou Laser CO2 (dono, 06/12)
  ('LADOS', 'SERI-SIL-01',   1, ARRAY['silicone'], NULL, NULL),
  ('LADOS', 'CO2-PL-01',     2, ARRAY['silicone'], NULL, NULL),
  -- sublimação: só garrafa preparada (dono, 06/12; R9.8)
  ('360',   'SUBL-CAN360-01', 9, NULL::text[], 'preparado_sublimacao', NULL)
) AS v(onde, codigo, ordem, materiais, requisito, minimo)
JOIN public.tabela_preco_gravacao_oficial t ON t.codigo_tabela = v.codigo
JOIN public.category_print_areas cpa
  ON cpa.category_id = '9b763494-a404-40a4-b5cd-f8888595046f'
 AND ((v.onde = 'LADOS' AND cpa.location_code IN ('LADO-A', 'LADO-B')) OR (v.onde = '360' AND cpa.location_code = '360'));

-- 5. Marcas iniciais das garrafas ----------------------------------------------------------
INSERT INTO public.product_print_attributes (product_id, corpo_cilindrico, preparado_sublimacao, parede, origem)
SELECT p.id,
       false,
       lower(p.name || ' ' || COALESCE(p.description, '')) ~ 'sublim',
       CASE WHEN lower(p.name || ' ' || COALESCE(p.description, '')) ~ '(parede dupla|dupla parede|double wall)'
            THEN 'dupla' ELSE 'a_confirmar' END,
       'texto do produto (20261206233000)'
  FROM public.products p
 WHERE p.is_active
   AND public.fn_category_print_template_category(p.category_id) = '9b763494-a404-40a4-b5cd-f8888595046f'
ON CONFLICT (product_id) DO NOTHING;

-- 6. Reaplica o modelo nas garrafas ativas -------------------------------------------------
-- soft-delete-exempt: copia de seguranca so para o rollback (append-only, sem uso pelo app)
CREATE TABLE public._bkp_gravacao_squeeze_20261206 AS
SELECT pat.id, pat.product_id, pat.is_active, pat.max_width, pat.max_height, pat.is_curved, pat.shape,
       pat.location_name, pat.location_order, pat.technique_order, pat.notes, now() AS saved_at
  FROM public.print_area_techniques pat
  JOIN public.products p ON p.id = pat.product_id
 WHERE p.is_active
   AND public.fn_category_print_template_category(p.category_id) = '9b763494-a404-40a4-b5cd-f8888595046f';

ALTER TABLE public._bkp_gravacao_squeeze_20261206 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public._bkp_gravacao_squeeze_20261206 FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public._bkp_gravacao_squeeze_20261206 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public._bkp_gravacao_squeeze_20261206 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT ON TABLE public._bkp_gravacao_squeeze_20261206 TO service_role;
  END IF;
END $$;
-- Sem policy de proposito: copia de seguranca so para o rollback (service_role/postgres).
COMMENT ON TABLE public._bkp_gravacao_squeeze_20261206 IS
  'Copia da gravacao das garrafas antes da 20261206233000 (rollback). Sem acesso pelo app.';

CREATE TEMP TABLE _modelo_squeeze ON COMMIT DROP AS
SELECT p.id AS product_id, t.*
  FROM public.products p
  CROSS JOIN LATERAL public.fn_category_template_for_product(p.id, '9b763494-a404-40a4-b5cd-f8888595046f') t
 WHERE p.is_active
   AND public.fn_category_print_template_category(p.category_id) = '9b763494-a404-40a4-b5cd-f8888595046f';

-- técnica que não está no modelo do produto: desliga (não apaga)
UPDATE public.print_area_techniques pat
   SET is_active = false, updated_at = now()
  FROM public._bkp_gravacao_squeeze_20261206 b
 WHERE pat.id = b.id AND pat.is_active
   AND NOT EXISTS (SELECT 1 FROM _modelo_squeeze m
                    WHERE m.product_id = pat.product_id AND m.location_code = pat.location_code
                      AND m.tabela_preco_id = pat.tabela_preco_id);

-- técnica do modelo: liga a que já existe (mantém a medida do fornecedor) ou cria
INSERT INTO public.print_area_techniques
  (product_id, tabela_preco_id, location_code, location_name, location_order,
   max_width, max_height, is_curved, shape, technique_order, is_active, notes)
SELECT m.product_id, m.tabela_preco_id, m.location_code, m.location_name, m.location_order,
       m.max_width, m.max_height, m.is_curved, m.shape, m.technique_order, true,
       'modelo_categoria v2 (cat=9b763494-a404-40a4-b5cd-f8888595046f)'
       || CASE WHEN m.min_quantidade IS NOT NULL THEN ' · mín. '||m.min_quantidade||' un.' ELSE '' END
  FROM _modelo_squeeze m
ON CONFLICT (product_id, location_code, tabela_preco_id) DO UPDATE
   SET is_active = true, technique_order = EXCLUDED.technique_order,
       notes = EXCLUDED.notes, updated_at = now();

DO $$
DECLARE v_tec integer; v_prod integer; v_sem integer; v_off integer; v_on integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = '9b763494-a404-40a4-b5cd-f8888595046f') THEN
    RAISE NOTICE 'Sem a categoria Squeeze | Garrafas (banco só com schema): modelo não semeado';
    RETURN;
  END IF;
  SELECT count(*) INTO v_tec FROM public.category_area_techniques cat
    JOIN public.category_print_areas cpa ON cpa.id = cat.category_print_area_id
   WHERE cpa.category_id = '9b763494-a404-40a4-b5cd-f8888595046f';
  -- 22 técnicas x 2 lados + 16 no 360°; menos que isso = falta tabela (20261206170000)
  IF v_tec <> 60 THEN
    RAISE EXCEPTION 'Modelo de Squeeze | Garrafas esperava 60 técnicas, achou % (falta aplicar a 20261206170000?)', v_tec;
  END IF;
  SELECT count(DISTINCT product_id) INTO v_prod FROM _modelo_squeeze;
  SELECT count(*) INTO v_sem FROM public.products p
   WHERE p.is_active
     AND public.fn_category_print_template_category(p.category_id) = '9b763494-a404-40a4-b5cd-f8888595046f'
     AND NOT EXISTS (SELECT 1 FROM _modelo_squeeze m WHERE m.product_id = p.id);
  SELECT count(*) INTO v_off FROM public.print_area_techniques pat JOIN public._bkp_gravacao_squeeze_20261206 b ON b.id = pat.id
   WHERE b.is_active AND NOT pat.is_active;
  SELECT count(*) INTO v_on FROM public.print_area_techniques pat
   WHERE pat.is_active AND pat.notes LIKE 'modelo_categoria v2 (cat=9b763494%';
  RAISE NOTICE 'Squeeze | Garrafas: % técnicas no modelo; % garrafas com o modelo (% linhas ativas); % garrafas sem técnica para o material (gravação a configurar); % técnicas copiadas desligadas',
    v_tec, v_prod, v_on, v_sem, v_off;
END $$;
