-- Rollback de 20261225180000_modo_lote_vazio_nao_derruba_gravacao.sql
DO $rb$
DECLARE
  v_de   constant text := $b$(NULLIF(current_setting('app.bulk_import_mode'::text, true), ''::text))::boolean$b$;
  v_para constant text := $a$(current_setting('app.bulk_import_mode'::text, true))::boolean$a$;
  r record;
BEGIN
  FOR r IN
    SELECT t.oid FROM pg_trigger t
     WHERE t.tgrelid = 'public.products'::regclass AND NOT t.tgisinternal
       AND position(v_de IN pg_get_triggerdef(t.oid)) > 0
  LOOP
    EXECUTE replace(replace(pg_get_triggerdef(r.oid), v_de, v_para), 'CREATE TRIGGER', 'CREATE OR REPLACE TRIGGER');
  END LOOP;
END
$rb$;

CREATE OR REPLACE FUNCTION public.fn_is_bulk_import_mode()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    SELECT COALESCE(
        current_setting('app.bulk_import_mode', true)::boolean,
        false
    );
$function$;
