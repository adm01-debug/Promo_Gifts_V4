CREATE OR REPLACE FUNCTION public.fn_dev_index_usage_report(_top integer DEFAULT 50, _only_review boolean DEFAULT true)
 RETURNS TABLE(tabela text, indice text, tamanho text, scans bigint, tipo text, recomendacao text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_top integer := GREATEST(LEAST(COALESCE(_top, 50), 200), 1);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT r.tabela, r.indice, r.tamanho, r.scans, r.tipo, r.recomendacao
  FROM public.fn_index_usage_report() WITH ORDINALITY AS r(tabela, indice, tamanho, scans, tipo, recomendacao, ord)
  WHERE (NOT COALESCE(_only_review, true)) OR r.recomendacao LIKE 'AVALIAR%'
  ORDER BY r.ord
  LIMIT v_top;
END;
$function$
