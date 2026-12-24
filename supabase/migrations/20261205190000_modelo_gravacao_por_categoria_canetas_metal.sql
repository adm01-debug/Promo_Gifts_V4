-- Modelo de gravação por categoria (regras R9.1 e R9.2) + modelo aprovado de Canetas | Metal (item 7 do plano).
-- Rollback: supabase/rollbacks/20261205190000_rollback.sql
--
-- Antes: produto novo sem técnica recebia a cópia das técnicas do produto mais comum da mesma
-- categoria (fn_apply_print_profiles, cron pipeline-print-profiles). Agora, se a categoria (ou a
-- categoria-mãe mais próxima) tem modelo aprovado, o produto recebe o modelo; sem modelo, segue a
-- inferência de antes. Produto que já tem técnica não é tocado.
-- Primeiro modelo: Canetas | Metal (vale também para Canetas | Metal | Roller, que não tem modelo
-- próprio): corpo Lado A e Lado B, 5 x 0,7 cm, com Laser Fiber, UV Digital, Tampografia e
-- Serigrafia (esta até 5 x 1,2 cm). É exatamente o que os 415 produtos ativos já têm hoje
-- (3.320 linhas em produção, 8 por produto, medido em 05/12/2026). Não muda nenhum produto.
-- Aprovado pelo dono em 04/12/2026 (02-MODELOS-DE-GRAVACAO.md §2) e no plano em 05/12/2026.

CREATE TABLE public.category_print_areas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id    uuid NOT NULL REFERENCES public.categories(id),
  location_code  text NOT NULL,
  location_name  text NOT NULL,
  location_order integer NOT NULL DEFAULT 1,
  max_width      numeric(6,2) NOT NULL CHECK (max_width > 0),
  max_height     numeric(6,2) NOT NULL CHECK (max_height > 0),
  is_curved      boolean NOT NULL DEFAULT false,
  shape          text NOT NULL DEFAULT 'rectangle',
  ativo          boolean NOT NULL DEFAULT true,
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz,
  CONSTRAINT uq_category_print_areas UNIQUE (category_id, location_code)
);
COMMENT ON TABLE public.category_print_areas IS
  'Modelo de gravação da categoria (R9.1): locais e medida máxima padrão. Categoria-filha sem modelo usa o da mãe (R9.2).';

CREATE TABLE public.category_area_techniques (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_print_area_id uuid NOT NULL REFERENCES public.category_print_areas(id),
  tabela_preco_id        uuid NOT NULL REFERENCES public.tabela_preco_gravacao_oficial(id),
  technique_order        integer NOT NULL DEFAULT 1,
  max_width              numeric(6,2) CHECK (max_width IS NULL OR max_width > 0),
  max_height             numeric(6,2) CHECK (max_height IS NULL OR max_height > 0),
  ativo                  boolean NOT NULL DEFAULT true,
  notes                  text,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  deleted_at             timestamptz,
  CONSTRAINT uq_category_area_techniques UNIQUE (category_print_area_id, tabela_preco_id)
);
COMMENT ON TABLE public.category_area_techniques IS
  'Técnicas permitidas em cada local do modelo da categoria. max_width/max_height só quando a técnica tem limite próprio.';

CREATE INDEX idx_fk_category_area_techniques_tabela_preco_id ON public.category_area_techniques (tabela_preco_id);

CREATE TRIGGER trg_category_print_areas_updated_at BEFORE UPDATE ON public.category_print_areas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_category_area_techniques_updated_at BEFORE UPDATE ON public.category_area_techniques
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.category_print_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_area_techniques ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.category_print_areas, public.category_area_techniques FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.category_print_areas, public.category_area_techniques TO authenticated;
GRANT ALL ON public.category_print_areas, public.category_area_techniques TO service_role;

CREATE POLICY cpa_select_auth ON public.category_print_areas FOR SELECT TO authenticated
  USING (deleted_at IS NULL);
CREATE POLICY cpa_admin_insert ON public.category_print_areas FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY cpa_admin_update ON public.category_print_areas FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY cpa_all_service ON public.category_print_areas TO service_role USING (true) WITH CHECK (true);

CREATE POLICY cat_select_auth ON public.category_area_techniques FOR SELECT TO authenticated
  USING (deleted_at IS NULL);
CREATE POLICY cat_admin_insert ON public.category_area_techniques FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY cat_admin_update ON public.category_area_techniques FOR UPDATE TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())))
  WITH CHECK (public.is_admin_or_above((SELECT auth.uid())));
CREATE POLICY cat_all_service ON public.category_area_techniques TO service_role USING (true) WITH CHECK (true);

-- R9.2: a própria categoria ou a mãe mais próxima que tenha modelo ativo.
CREATE OR REPLACE FUNCTION public.fn_category_print_template_category(p_category_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH RECURSIVE sobe AS (
    SELECT c.id, c.parent_id, 0 AS nivel FROM public.categories c WHERE c.id = p_category_id
    UNION ALL
    SELECT c.id, c.parent_id, s.nivel + 1
    FROM public.categories c JOIN sobe s ON c.id = s.parent_id
    WHERE s.nivel < 10
  )
  SELECT s.id FROM sobe s
  WHERE EXISTS (
    SELECT 1 FROM public.category_print_areas cpa
    JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
    WHERE cpa.category_id = s.id AND cpa.ativo AND cpa.deleted_at IS NULL
      AND cat.ativo AND cat.deleted_at IS NULL)
  ORDER BY s.nivel
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.fn_category_print_template_category(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_category_print_template_category(uuid) TO authenticated, service_role;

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
    -- R9.1/R9.2: categoria (ou categoria-mãe) com modelo aprovado usa o modelo;
    -- a inferência pelo produto mais comum fica só para quem ainda não tem modelo.
    v_model_cat := public.fn_category_print_template_category(v_prod.category_id);
    IF v_model_cat IS NOT NULL THEN
      IF NOT p_dry_run THEN
        INSERT INTO public.print_area_techniques
          (product_id, tabela_preco_id, location_code, location_name, location_order,
           max_width, max_height, is_curved, shape, technique_order, is_active, notes)
        SELECT v_prod.id, cat.tabela_preco_id, cpa.location_code, cpa.location_name, cpa.location_order,
               COALESCE(cat.max_width, cpa.max_width), COALESCE(cat.max_height, cpa.max_height),
               cpa.is_curved, cpa.shape, cat.technique_order, true,
               'modelo_categoria v1 (cat='||v_model_cat||')'
        FROM public.category_print_areas cpa
        JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
        WHERE cpa.category_id = v_model_cat
          AND cpa.ativo AND cpa.deleted_at IS NULL
          AND cat.ativo AND cat.deleted_at IS NULL;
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
    'produtos_processados', v_applied + v_skipped,
    'produtos_aplicados', v_applied, 'produtos_pelo_modelo_da_categoria', v_por_modelo,
    'produtos_sem_perfil_confiavel', v_skipped);
END;
$function$;

-- Modelo aprovado de Canetas | Metal. Só semeia onde a categoria existe: o replay do E40
-- aplica esta migration sobre um banco só com schema, sem categorias.
INSERT INTO public.category_print_areas (category_id, location_code, location_name, location_order, max_width, max_height, is_curved, shape, notes)
SELECT v.* FROM (VALUES
  ('cad28bda-dc4b-4938-b88b-8653ee4e6c1f'::uuid, 'LADO-A', 'Lado A', 1, 5.00, 0.70, false, 'rectangle', 'Modelo aprovado pelo dono em 04/12/2026'),
  ('cad28bda-dc4b-4938-b88b-8653ee4e6c1f'::uuid, 'LADO-B', 'Lado B', 2, 5.00, 0.70, false, 'rectangle', 'Modelo aprovado pelo dono em 04/12/2026')
) AS v(category_id, location_code, location_name, location_order, max_width, max_height, is_curved, shape, notes)
WHERE EXISTS (SELECT 1 FROM public.categories c WHERE c.id = v.category_id);

INSERT INTO public.category_area_techniques (category_print_area_id, tabela_preco_id, technique_order, max_width, max_height)
SELECT cpa.id, t.id, v.ordem, v.larg, v.alt
FROM public.category_print_areas cpa
CROSS JOIN (VALUES ('FIBER-MCN-01', 1, NULL::numeric, NULL::numeric),
                   ('UVDIG-MCN-01', 2, NULL, NULL),
                   ('TAMPO-MCN-01', 3, NULL, NULL),
                   ('SERIUV-MCN-01', 4, 5.00, 1.20)) AS v(codigo, ordem, larg, alt)
JOIN public.tabela_preco_gravacao_oficial t ON t.codigo_tabela = v.codigo
WHERE cpa.category_id = 'cad28bda-dc4b-4938-b88b-8653ee4e6c1f';

DO $$
DECLARE v_n integer; v_div integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = 'cad28bda-dc4b-4938-b88b-8653ee4e6c1f') THEN
    RAISE NOTICE 'Sem a categoria Canetas | Metal (banco só com schema): modelo não semeado';
    RETURN;
  END IF;
  SELECT count(*) INTO v_n FROM public.category_area_techniques cat
  JOIN public.category_print_areas cpa ON cpa.id = cat.category_print_area_id
  WHERE cpa.category_id = 'cad28bda-dc4b-4938-b88b-8653ee4e6c1f';
  IF v_n <> 8 THEN
    RAISE EXCEPTION 'Modelo de Canetas | Metal esperava 8 técnicas (2 locais x 4), achou %', v_n;
  END IF;
  IF public.fn_category_print_template_category('e1f58712-64f2-4574-af58-50595b0d258b')
     IS DISTINCT FROM 'cad28bda-dc4b-4938-b88b-8653ee4e6c1f'::uuid THEN
    RAISE EXCEPTION 'Canetas | Metal | Roller deveria herdar o modelo de Canetas | Metal';
  END IF;
  -- Só informa: produtos ativos cuja gravação difere do modelo (esperado 0 em 05/12/2026).
  SELECT count(*) INTO v_div FROM (
    SELECT p.id FROM public.products p
    WHERE p.is_active AND p.category_id IN ('cad28bda-dc4b-4938-b88b-8653ee4e6c1f','e1f58712-64f2-4574-af58-50595b0d258b')
      AND (SELECT string_agg(x.k, ';' ORDER BY x.k) FROM (
             SELECT pat.location_code||'|'||t.codigo_tabela||'|'||pat.max_width||'x'||pat.max_height AS k
             FROM public.print_area_techniques pat JOIN public.tabela_preco_gravacao_oficial t ON t.id = pat.tabela_preco_id
            WHERE pat.product_id = p.id AND pat.is_active) x)
          IS DISTINCT FROM
          (SELECT string_agg(y.k, ';' ORDER BY y.k) FROM (
             SELECT cpa.location_code||'|'||t.codigo_tabela||'|'||COALESCE(cat.max_width, cpa.max_width)||'x'||COALESCE(cat.max_height, cpa.max_height) AS k
             FROM public.category_print_areas cpa JOIN public.category_area_techniques cat ON cat.category_print_area_id = cpa.id
             JOIN public.tabela_preco_gravacao_oficial t ON t.id = cat.tabela_preco_id
            WHERE cpa.category_id = 'cad28bda-dc4b-4938-b88b-8653ee4e6c1f') y)
  ) d;
  RAISE NOTICE 'Canetas | Metal: % produto(s) ativo(s) com gravação diferente do modelo', v_div;
END $$;
