CREATE OR REPLACE FUNCTION public.fn_f23_validar_prata(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r public.produtos_padronizacao%ROWTYPE;
  v_faltas jsonb;
BEGIN
  SELECT * INTO r FROM public.produtos_padronizacao WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'padronizacao_nao_encontrada', 'id', p_id);
  END IF;
  v_faltas := public.fn_f23_prata_faltas(r);
  IF r.validation_errors IS DISTINCT FROM v_faltas THEN
    PERFORM set_config('app.f23_validando', 'on', true);
    UPDATE public.produtos_padronizacao SET validation_errors = v_faltas WHERE id = p_id;
    PERFORM set_config('app.f23_validando', '', true);
  END IF;
  RETURN jsonb_build_object('success', true, 'id', p_id, 'faltas', COALESCE(v_faltas, '[]'::jsonb));
END
$function$
