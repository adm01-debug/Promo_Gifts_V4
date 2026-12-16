-- Migration: 20261225180000_modo_lote_vazio_nao_derruba_gravacao
-- Rollback: supabase/rollbacks/20261225180000_rollback.sql
--
-- CAUSA (log do Postgres de 15/12/2026 21:15 UTC):
--   5 gatilhos de public.products e fn_is_bulk_import_mode() convertem current_setting('app.bulk_import_mode')
--   direto para boolean. Rotinas de lote ligam esse parametro so na transacao; quando ela termina, o Postgres
--   deixa o valor '' na conexao (nao NULL). Como a API reaproveita conexoes, o proximo UPDATE em products nessa
--   conexao falha: invalid input syntax for type boolean: "". Por isso a falha e intermitente.
--
-- CORRECAO: NULLIF(..., '') antes da conversao. Vazio passa a valer "desligado", igual a ausente.
-- Nao muda quando cada gatilho dispara com o parametro ausente, 'true' ou 'false'. Nao toca em dados.

DO $mig$
DECLARE
  v_de   constant text := $a$(current_setting('app.bulk_import_mode'::text, true))::boolean$a$;
  v_para constant text := $b$(NULLIF(current_setting('app.bulk_import_mode'::text, true), ''::text))::boolean$b$;
  v_nomes constant text[] := ARRAY['trg_auto_classify_product','trg_extract_materials_from_name',
    'trg_product_automation','trg_products_auto_materials','trg_products_seo_autofill'];
  r record;
  v_def text;
  v_n int := 0;
BEGIN
  FOR r IN
    SELECT t.oid, t.tgname FROM pg_trigger t
     WHERE t.tgrelid = 'public.products'::regclass AND NOT t.tgisinternal AND t.tgname = ANY (v_nomes)
       AND t.tgenabled = 'O'
     ORDER BY t.tgname
  LOOP
    v_def := pg_get_triggerdef(r.oid);
    IF length(v_def) - length(replace(v_def, v_de, '')) <> length(v_de) THEN
      RAISE EXCEPTION 'deriva: gatilho % sem a conversao esperada', r.tgname;
    END IF;
    EXECUTE replace(replace(v_def, v_de, v_para), 'CREATE TRIGGER', 'CREATE OR REPLACE TRIGGER');
    v_n := v_n + 1;
  END LOOP;
  IF v_n <> 5 THEN
    RAISE EXCEPTION 'deriva: esperados 5 gatilhos ativos em public.products, encontrados %', v_n;
  END IF;
END
$mig$;

CREATE OR REPLACE FUNCTION public.fn_is_bulk_import_mode()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT COALESCE(
        NULLIF(current_setting('app.bulk_import_mode', true), '')::boolean,
        false
    );
$function$;
