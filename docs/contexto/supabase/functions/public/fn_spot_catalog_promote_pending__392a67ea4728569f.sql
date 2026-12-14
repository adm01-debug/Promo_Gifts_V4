CREATE OR REPLACE FUNCTION public.fn_spot_catalog_promote_pending(p_limit integer DEFAULT 400)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_sup   uuid := public.fn_resolve_supplier('STRICKER');
  v_ref   text;
  v_res   jsonb;
  v_ok    int := 0;
  v_err   int := 0;
  v_errs  jsonb := '[]'::jsonb;
  v_rest  int := 0;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 THEN
    RAISE EXCEPTION 'fn_spot_catalog_promote_pending: p_limit deve ser >= 1';
  END IF;

  FOR v_ref IN
    SELECT DISTINCT spr.raw_data->>'ProdReference' AS ref
    FROM public.supplier_products_raw spr
    WHERE spr.supplier_id = v_sup
      AND spr.status = 'pending'::public.supplier_raw_status
      AND spr.raw_data->>'ProdReference' IS NOT NULL
    ORDER BY ref
    LIMIT p_limit
  LOOP
    BEGIN
      v_res := public.fn_spot_process_ref(v_ref);
      IF COALESCE((v_res->>'success')::boolean, false) THEN
        -- Fecha o ciclo: sem isto o raw fica 'pending' para sempre e o lote
        -- reprocessa as mesmas refs todo dia. O trigger fn_spr_before_write
        -- nao descarta UPDATE que muda status e grava processed_at.
        UPDATE public.supplier_products_raw spr
           SET status = 'processed'::public.supplier_raw_status,
               processed_at = now()
         WHERE spr.supplier_id = v_sup
           AND spr.raw_data->>'ProdReference' = v_ref
           AND spr.status = 'pending'::public.supplier_raw_status;
        v_ok := v_ok + 1;
      ELSE
        v_err := v_err + 1;
        IF jsonb_array_length(v_errs) < 10 THEN
          v_errs := v_errs || jsonb_build_object('ref', v_ref, 'motivo', COALESCE(v_res->>'error', 'sem_success'));
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_err := v_err + 1;
      IF jsonb_array_length(v_errs) < 10 THEN
        v_errs := v_errs || jsonb_build_object('ref', v_ref, 'erro', SQLERRM, 'sqlstate', SQLSTATE);
      END IF;
    END;
  END LOOP;

  SELECT count(DISTINCT spr.raw_data->>'ProdReference')
    INTO v_rest
    FROM public.supplier_products_raw spr
   WHERE spr.supplier_id = v_sup
     AND spr.status = 'pending'::public.supplier_raw_status
     AND spr.raw_data->>'ProdReference' IS NOT NULL;

  RETURN jsonb_build_object(
    'promovidos', v_ok,
    'erros', v_err,
    'error_samples', v_errs,
    'limit', p_limit,
    'restantes', v_rest
  );
END;
$function$
