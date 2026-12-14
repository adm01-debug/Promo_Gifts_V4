CREATE OR REPLACE FUNCTION public.fn_dev_supplier_pipeline_health()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_xbz_id uuid;
  v_xbz jsonb;
  v_sm jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  SELECT s.id INTO v_xbz_id FROM public.suppliers s WHERE upper(s.code) = 'XBZ' LIMIT 1;

  BEGIN
    IF v_xbz_id IS NULL THEN
      v_xbz := jsonb_build_object('error', 'fornecedor XBZ não encontrado em suppliers');
    ELSE
      v_xbz := public.fn_site_pipeline_health(v_xbz_id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_xbz := jsonb_build_object('error', SQLERRM);
  END;

  BEGIN
    v_sm := public.fn_sm_pipeline_health();
  EXCEPTION WHEN OTHERS THEN
    v_sm := jsonb_build_object('error', SQLERRM);
  END;

  RETURN jsonb_build_object('xbz', v_xbz, 'somarcas', v_sm);
END;
$function$
