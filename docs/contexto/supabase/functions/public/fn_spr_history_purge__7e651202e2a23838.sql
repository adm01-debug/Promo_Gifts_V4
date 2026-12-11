CREATE OR REPLACE FUNCTION public.fn_spr_history_purge(p_keep_months integer DEFAULT 24)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF p_keep_months IS NULL OR p_keep_months < 1 THEN
    RAISE EXCEPTION 'p_keep_months deve ser >= 1 (recebido: %)', p_keep_months;
  END IF;
  IF to_regclass('public.supplier_products_raw_history_archive') IS NULL THEN
    RAISE EXCEPTION 'fn_spr_history_purge: arquivo do historico (20261209010000) nao existe; nada foi movido';
  END IF;
  -- move (copia para o arquivo e so entao remove da origem) as versoes com mais de p_keep_months meses
  RETURN public.fn_purge_spr_history(p_keep_months * 30);
END;
$function$
