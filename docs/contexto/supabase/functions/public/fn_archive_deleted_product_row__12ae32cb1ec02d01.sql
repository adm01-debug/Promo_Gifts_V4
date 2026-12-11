CREATE OR REPLACE FUNCTION public.fn_archive_deleted_product_row()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_linha jsonb;
  v_pid   text;
  v_papel text := current_setting('role', true);
BEGIN
  -- só roda como gatilho AFTER DELETE por linha (não é chamável como função: retorna trigger)
  IF TG_OP <> 'DELETE' OR TG_LEVEL <> 'ROW' OR TG_WHEN <> 'AFTER' THEN
    RAISE EXCEPTION 'fn_archive_deleted_product_row só serve para gatilho AFTER DELETE por linha'
      USING ERRCODE = '42501';
  END IF;

  v_linha := to_jsonb(OLD);
  v_pid   := v_linha ->> 'product_id';

  INSERT INTO public.product_data_archive
    (tabela, linha, apagado_por, papel_db, origem, product_id)
  VALUES (
    format('%I.%I', TG_TABLE_SCHEMA, TG_TABLE_NAME),
    v_linha,
    auth.uid(),
    CASE WHEN v_papel IS NULL OR v_papel IN ('', 'none') THEN session_user::text ELSE v_papel END,
    NULLIF(current_setting('app.write_source', true), ''),
    CASE WHEN v_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN v_pid::uuid END
  );
  RETURN NULL;
END;
$function$
