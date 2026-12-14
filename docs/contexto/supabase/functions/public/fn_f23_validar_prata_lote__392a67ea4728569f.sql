CREATE OR REPLACE FUNCTION public.fn_f23_validar_prata_lote(p_limit integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_exam bigint;
  v_grav bigint;
BEGIN
  SELECT count(*) INTO v_exam FROM public.produtos_padronizacao WHERE status = 'promoted';
  PERFORM set_config('app.f23_validando', 'on', true);
  WITH calc AS (
    SELECT pp.id, public.fn_f23_prata_faltas(pp) AS faltas
      FROM public.produtos_padronizacao pp
     WHERE pp.status = 'promoted'
  ), alvo AS (
    SELECT c.id, c.faltas
      FROM calc c
      JOIN public.produtos_padronizacao pp ON pp.id = c.id
     WHERE pp.validation_errors IS DISTINCT FROM c.faltas
     ORDER BY c.id
     LIMIT p_limit
  )
  UPDATE public.produtos_padronizacao pp
     SET validation_errors = a.faltas
    FROM alvo a
   WHERE pp.id = a.id;
  GET DIAGNOSTICS v_grav = ROW_COUNT;
  PERFORM set_config('app.f23_validando', '', true);
  RETURN jsonb_build_object('success', true, 'examinadas', v_exam, 'gravadas', v_grav);
END
$function$
