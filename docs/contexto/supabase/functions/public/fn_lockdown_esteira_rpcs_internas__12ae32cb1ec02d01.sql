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
  SELECT coalesce(array_agg(p.assinatura ORDER BY p.assinatura), '{}') INTO v_ausentes
    FROM public.esteira_rpcs_protegidas p WHERE to_regprocedure(p.assinatura) IS NULL;

  -- Fecha pelo nome: recriar a rotina com outra assinatura nao a deixa aberta. So tira: o servidor ja nasce com a permissao,
  -- e devolve-la aqui reabriria rotina encerrada para todos.
  FOR r IN SELECT p.oid::regprocedure AS alvo FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace
              AND 'public.' || p.proname IN (SELECT split_part(e.assinatura, '(', 1) FROM public.esteira_rpcs_protegidas e)
            ORDER BY 1 LOOP
    v_oid := r.alvo;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_oid);
    v_fechadas := v_fechadas + 1;
  END LOOP;

  FOR r IN SELECT p.oid::regprocedure AS alvo FROM pg_proc p
            WHERE p.pronamespace = 'public'::regnamespace
              AND 'public.' || p.proname IN (SELECT split_part(e.assinatura, '(', 1) FROM public.esteira_rpcs_protegidas e)
            ORDER BY 1 LOOP
    v_oid := r.alvo;
    IF has_function_privilege('authenticated', v_oid, 'EXECUTE')
       OR has_function_privilege('anon', v_oid, 'EXECUTE') THEN
      v_abertas := v_abertas || v_oid::text;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'fechadas', v_fechadas,
    'ausentes', to_jsonb(v_ausentes),
    'ainda_abertas', to_jsonb(v_abertas)
  );
END $function$
