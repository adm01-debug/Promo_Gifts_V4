CREATE OR REPLACE FUNCTION public.fn_spot_customization_ingest(p_payload jsonb, p_import_batch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_sid        uuid;
  v_batch      uuid := COALESCE(p_import_batch_id, gen_random_uuid());
  v_item       jsonb;
  v_opt        text;
  v_code       text;
  v_type       text;
  v_fetched    int := 0;
  v_upserted   int := 0;
  v_skipped    int := 0;
  v_errors     int := 0;
  v_errsample  jsonb := '[]'::jsonb;
BEGIN
  IF jsonb_typeof(p_payload->'CustomizationTables') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'fn_spot_customization_ingest: payload sem array CustomizationTables';
  END IF;

  SELECT public.fn_resolve_supplier('STRICKER') INTO v_sid;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'CustomizationTables') LOOP
    v_fetched := v_fetched + 1;
    BEGIN
      v_opt := NULLIF(TRIM(v_item->>'TableCodeOption'), '');
      IF v_opt IS NULL THEN
        v_skipped := v_skipped + 1;
        IF jsonb_array_length(v_errsample) < 10 THEN
          v_errsample := v_errsample || jsonb_build_object('motivo', 'sem_table_code_option');
        END IF;
        CONTINUE;
      END IF;
      v_code := NULLIF(TRIM(COALESCE(v_item->>'TableCode', v_item->>'TableFullcode')), '');
      v_type := NULLIF(TRIM(v_item->>'CustomizationTypeName'), '');
      PERFORM public.upsert_supplier_customization_raw(v_sid, v_opt, v_item, v_code, v_type, v_batch);
      v_upserted := v_upserted + 1;
    EXCEPTION WHEN OTHERS THEN
      v_errors := v_errors + 1;
      IF jsonb_array_length(v_errsample) < 10 THEN
        v_errsample := v_errsample || jsonb_build_object('table_code_option', v_opt, 'erro', SQLERRM);
      END IF;
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'fetched', v_fetched,
    'upserted', v_upserted,
    'skipped', v_skipped,
    'errors', v_errors,
    'error_samples', v_errsample,
    'import_batch_id', v_batch
  );
END;
$function$
