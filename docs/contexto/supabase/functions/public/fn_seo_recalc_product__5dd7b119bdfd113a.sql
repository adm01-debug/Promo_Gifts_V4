CREATE OR REPLACE FUNCTION public.fn_seo_recalc_product(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_prev   INTEGER;
  v_slug   TEXT;
  v_mtitle TEXT;
  v_score  INTEGER;
  v_issues JSONB;
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(seo_score, 0), slug, meta_title
    INTO v_prev, v_slug, v_mtitle
    FROM public.products WHERE id = p_product_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'produto não encontrado');
  END IF;

  SELECT s.score, s.issues INTO v_score, v_issues
    FROM public.calculate_seo_score(p_product_id) s;

  UPDATE public.products
     SET seo_score = v_score, seo_issues = v_issues, seo_last_audit_at = now()
   WHERE id = p_product_id;

  -- mesma gravacao de historico de fn_update_all_seo_scores; aqui o gatilho e 'manual'
  INSERT INTO public.seo_audit_log (
    id, entity_type, entity_id, seo_score, previous_score,
    issues, warnings, passed_checks, suggestions, meta_snapshot, audited_at, audit_trigger
  ) VALUES (
    gen_random_uuid(), 'product', p_product_id, v_score, v_prev,
    COALESCE(v_issues, '[]'::jsonb), '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    jsonb_build_object('slug', v_slug, 'meta_title', v_mtitle, 'scored_at', now()),
    now(), 'manual'
  );

  RETURN jsonb_build_object('success', true, 'seo_score', v_score,
                            'previous_score', v_prev, 'issues', COALESCE(v_issues, '[]'::jsonb));
END;
$function$
