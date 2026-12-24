-- Migration: 20261226100000_inferencia_de_local_so_aprende_de_manual
-- Rollback: supabase/rollbacks/20261226100000_rollback.sql
--
-- CAUSA (medida em producao, 16 e 21/12/2026, somente leitura):
--   fn_apply_print_profiles (cron pipeline-print-profiles, a cada 15 min) da locais de gravacao a produto sem
--   nenhum, copiando o conjunto mais comum da categoria. Ao medir "o mais comum" ela conta tambem as linhas que
--   ela mesma criou ('profile_inference v1'), entao um erro vira maioria e se repete: 2.152 produtos tem locais
--   inferidos, e ha GOMO em estojo, CIRCULAR em avental, LAMINA em tabua, PLAQUINHA em caderneta.
--
-- O QUE MUDA
--   A inferencia so aprende de local configurado a mao ou vindo de modelo de categoria aprovado
--   (notes que NAO comecam com 'profile_inference'). O produto exemplar tambem so empresta essas linhas.
--   Efeito medido: categorias com base suficiente (n>=3 e 60%) caem de 98 para 49. Produto de categoria sem
--   base fica sem local ("gravacao a configurar"), em vez de receber copia.
--   NAO mexe em nenhuma linha existente: os locais ja copiados continuam como estao (decisao do dono pendente).
--   Nao muda cron, grants nem a parte do modelo de categoria. Corpo identico ao da 20261206233000, fora os 3 filtros.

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
        -- so aprende de local configurado a mao ou vindo de modelo aprovado; copia da propria inferencia nao conta
        AND COALESCE(pat.notes, '') NOT LIKE 'profile_inference%'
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
      WHERE t.product_id = v_template AND t.is_active
        AND COALESCE(t.notes, '') NOT LIKE 'profile_inference%';
      GET DIAGNOSTICS v_areas = ROW_COUNT;
    ELSE
      SELECT count(*) INTO v_areas FROM public.print_area_techniques t
      WHERE t.product_id = v_template AND t.is_active
        AND COALESCE(t.notes, '') NOT LIKE 'profile_inference%';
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
