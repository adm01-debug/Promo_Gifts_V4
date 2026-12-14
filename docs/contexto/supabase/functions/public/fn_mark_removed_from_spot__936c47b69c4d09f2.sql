CREATE OR REPLACE FUNCTION public.fn_mark_removed_from_spot(p_current_skus text[], p_dry_run boolean DEFAULT true, p_min_coverage numeric DEFAULT 0.80)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_supplier_id uuid;
  v_skus text[];
  v_min numeric := LEAST(GREATEST(COALESCE(p_min_coverage, 0.80), 0.5), 1);
  v_known integer;
  v_seen integer;
  v_coverage numeric;
  v_to_remove integer;
  v_to_restore integer;
  v_sample text[];
  v_result jsonb;
  v_applied_remove integer := 0;
  v_applied_restore integer := 0;
BEGIN
  SELECT id INTO v_supplier_id
    FROM public.suppliers
   WHERE code IN ('STRICKER', 'SPOT')
   ORDER BY (code = 'STRICKER') DESC
   LIMIT 1;

  IF v_supplier_id IS NULL THEN
    RETURN jsonb_build_object('aborted', true, 'reason', 'fornecedor_nao_encontrado', 'dry_run', p_dry_run);
  END IF;

  SELECT array_agg(DISTINCT btrim(s))
    INTO v_skus
    FROM unnest(COALESCE(p_current_skus, ARRAY[]::text[])) AS s
   WHERE s IS NOT NULL AND btrim(s) <> '';

  IF v_skus IS NULL OR cardinality(v_skus) = 0 THEN
    v_result := jsonb_build_object('aborted', true, 'reason', 'lista_vazia', 'dry_run', p_dry_run,
                                   'known_active', 0, 'seen', 0, 'coverage', 0,
                                   'to_remove', 0, 'to_restore', 0, 'applied_remove', 0, 'applied_restore', 0);
  ELSE
    SELECT count(*), count(*) FILTER (WHERE supplier_sku = ANY (v_skus))
      INTO v_known, v_seen
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND supplier_sku IS NOT NULL
       AND COALESCE(removed_from_api, false) = false;

    v_coverage := CASE WHEN v_known > 0 THEN round(v_seen::numeric / v_known, 4) ELSE 0 END;

    SELECT count(*) INTO v_to_remove
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND supplier_sku IS NOT NULL
       AND COALESCE(removed_from_api, false) = false
       AND supplier_sku <> ALL (v_skus);

    SELECT count(*) INTO v_to_restore
      FROM public.variant_supplier_sources
     WHERE supplier_id = v_supplier_id
       AND removed_from_api = true
       AND supplier_sku = ANY (v_skus);

    SELECT array_agg(supplier_sku ORDER BY supplier_sku) INTO v_sample
      FROM (
        SELECT supplier_sku
          FROM public.variant_supplier_sources
         WHERE supplier_id = v_supplier_id
           AND supplier_sku IS NOT NULL
           AND COALESCE(removed_from_api, false) = false
           AND supplier_sku <> ALL (v_skus)
         ORDER BY supplier_sku
         LIMIT 50
      ) q;

    v_result := jsonb_build_object(
      'aborted', false, 'reason', NULL, 'dry_run', p_dry_run,
      'known_active', v_known, 'seen', v_seen, 'coverage', v_coverage, 'min_coverage', v_min,
      'to_remove', v_to_remove, 'to_restore', v_to_restore,
      'sample_remove', to_jsonb(COALESCE(v_sample, ARRAY[]::text[])),
      'applied_remove', 0, 'applied_restore', 0
    );

    IF v_known = 0 OR v_coverage < v_min THEN
      v_result := v_result || jsonb_build_object('aborted', true, 'reason', 'cobertura_insuficiente');
    ELSIF NOT p_dry_run THEN
      UPDATE public.variant_supplier_sources
         SET removed_from_api = true,
             removed_at = now(),
             sync_status = 'removed',
             updated_at = now()
       WHERE supplier_id = v_supplier_id
         AND supplier_sku IS NOT NULL
         AND COALESCE(removed_from_api, false) = false
         AND supplier_sku <> ALL (v_skus);
      GET DIAGNOSTICS v_applied_remove = ROW_COUNT;

      UPDATE public.variant_supplier_sources
         SET removed_from_api = false,
             removed_at = NULL,
             sync_status = 'synced',
             updated_at = now()
       WHERE supplier_id = v_supplier_id
         AND removed_from_api = true
         AND supplier_sku = ANY (v_skus);
      GET DIAGNOSTICS v_applied_restore = ROW_COUNT;

      v_result := v_result || jsonb_build_object(
        'applied_remove', v_applied_remove, 'applied_restore', v_applied_restore
      );
    END IF;
  END IF;

  -- Só execuções reais (inclusive as abortadas) ficam no log de sync.
  IF NOT p_dry_run THEN
    INSERT INTO public.product_sync_logs
      (source, status, records_processed, records_updated, payload, error_message, triggered_by, completed_at)
    VALUES (
      'spot_removed_sweep',
      CASE WHEN (v_result->>'aborted')::boolean THEN 'aborted' ELSE 'success' END,
      COALESCE((v_result->>'seen')::integer, 0),
      v_applied_remove + v_applied_restore,
      v_result,
      v_result->>'reason',
      (SELECT auth.uid()),
      now()
    );
  END IF;

  RETURN v_result;
END;
$function$
