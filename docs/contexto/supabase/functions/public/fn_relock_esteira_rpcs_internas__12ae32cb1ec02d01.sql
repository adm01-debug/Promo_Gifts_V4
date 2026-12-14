CREATE OR REPLACE FUNCTION public.fn_relock_esteira_rpcs_internas()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM pg_event_trigger_ddl_commands() c
      JOIN public.esteira_rpcs_protegidas p
        ON split_part(c.object_identity, '(', 1) = split_part(p.assinatura, '(', 1)
     WHERE c.object_type = 'function'
  ) THEN
    PERFORM public.fn_lockdown_esteira_rpcs_internas();
  END IF;
END $function$
