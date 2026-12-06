-- Rollback de 20261206233000_modelo_squeeze_garrafas
-- Devolve a gravação das garrafas ao estado da cópia, remove o modelo de Squeeze | Garrafas,
-- as marcas por produto e as condições por técnica, e volta fn_apply_print_profiles à versão
-- da 20261205190000.
DELETE FROM public.print_area_techniques pat
 WHERE pat.notes LIKE 'modelo_categoria v2 (cat=9b763494-a404-40a4-b5cd-f8888595046f)%'
   AND NOT EXISTS (SELECT 1 FROM public._bkp_gravacao_squeeze_20261206 b WHERE b.id = pat.id);
UPDATE public.print_area_techniques pat
   SET is_active = b.is_active, max_width = b.max_width, max_height = b.max_height,
       is_curved = b.is_curved, shape = b.shape, location_name = b.location_name,
       location_order = b.location_order, technique_order = b.technique_order,
       notes = b.notes, updated_at = now()
  FROM public._bkp_gravacao_squeeze_20261206 b
 WHERE pat.id = b.id;
DROP TABLE IF EXISTS public._bkp_gravacao_squeeze_20261206;

DELETE FROM public.category_area_techniques cat
 USING public.category_print_areas cpa
 WHERE cat.category_print_area_id = cpa.id AND cpa.category_id = '9b763494-a404-40a4-b5cd-f8888595046f';
DELETE FROM public.category_print_areas WHERE category_id = '9b763494-a404-40a4-b5cd-f8888595046f';

CREATE OR REPLACE FUNCTION public.fn_apply_print_profiles(p_limit integer DEFAULT 200, p_dry_run boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

DROP FUNCTION IF EXISTS public.fn_category_template_for_product(uuid, uuid);
DROP FUNCTION IF EXISTS public.fn_product_body_material(uuid);
DROP TABLE IF EXISTS public.product_print_attributes;
DROP INDEX IF EXISTS public.uq_category_area_techniques;
ALTER TABLE public.category_area_techniques
  ADD CONSTRAINT uq_category_area_techniques UNIQUE (category_print_area_id, tabela_preco_id);
ALTER TABLE public.category_area_techniques
  DROP COLUMN IF EXISTS materiais,
  DROP COLUMN IF EXISTS requisito,
  DROP COLUMN IF EXISTS min_quantidade;
