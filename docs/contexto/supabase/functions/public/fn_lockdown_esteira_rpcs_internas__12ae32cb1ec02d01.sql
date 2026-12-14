CREATE OR REPLACE FUNCTION public.fn_lockdown_esteira_rpcs_internas()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r            record;
  v_oid        regprocedure;
  v_fechadas   integer := 0;
  v_ausentes   text[] := '{}';
  v_abertas    text[] := '{}';
BEGIN
  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    IF v_oid IS NULL THEN
      v_ausentes := v_ausentes || r.assinatura;
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_oid);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_oid);
    v_fechadas := v_fechadas + 1;
  END LOOP;

  FOR r IN SELECT assinatura FROM public.esteira_rpcs_protegidas ORDER BY assinatura LOOP
    v_oid := to_regprocedure(r.assinatura);
    CONTINUE WHEN v_oid IS NULL;
    IF has_function_privilege('authenticated', v_oid, 'EXECUTE')
       OR has_function_privilege('anon', v_oid, 'EXECUTE')
       OR NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      v_abertas := v_abertas || r.assinatura;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'fechadas', v_fechadas,
    'ausentes', to_jsonb(v_ausentes),
    'ainda_abertas', to_jsonb(v_abertas)
  );
END $function$
