CREATE OR REPLACE FUNCTION public.fn_auto_revoke_secdef_public_execute()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog', 'pg_temp'
AS $function$
DECLARE
  obj            record;
  func_name      text;
  func_args      text;
  is_secdef      boolean;
  is_whitelisted boolean;
BEGIN
  FOR obj IN
    SELECT object_type, schema_name, object_identity, objid
    FROM pg_event_trigger_ddl_commands()
    WHERE object_type IN ('function', 'procedure')
      AND schema_name = 'public'
  LOOP
    SELECT p.prosecdef INTO is_secdef
    FROM pg_proc p WHERE p.oid = obj.objid;
    IF NOT is_secdef THEN
      -- Quem nao e DEFINER nao pula a permissao de ninguem, mas tambem nao nasce aberta a todos: concessao direta fica.
      EXECUTE format('REVOKE EXECUTE ON %s %s FROM PUBLIC', upper(obj.object_type), obj.objid::regprocedure);
      CONTINUE;
    END IF;

    SELECT p.proname, pg_get_function_identity_arguments(p.oid)
    INTO func_name, func_args
    FROM pg_proc p WHERE p.oid = obj.objid;

    -- A lista de rotinas internas vale mais que as excecoes abaixo, com qualquer assinatura.
    is_whitelisted := NOT EXISTS (
      SELECT 1 FROM public.esteira_rpcs_protegidas p WHERE split_part(p.assinatura, '(', 1) = 'public.' || func_name
    ) AND func_name IN (
      -- so o que visitante usa de verdade; o resto da lista antiga ja estava fechado e reabriria se fosse recriado
      'fn_super_filtro', 'fn_super_filtro_facets', 'fn_super_filtro_price_range', 'check_login_rate_limit',
      'magazine_recipient_open', 'magazine_recipient_progress', 'request_password_reset', 'audit_security_definer_acl'
    );

    IF NOT is_whitelisted THEN
      BEGIN
        IF func_args IS NOT NULL AND func_args != '' THEN
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
            func_name, func_args
          );
        ELSE
          EXECUTE format(
            'REVOKE EXECUTE ON FUNCTION public.%I() FROM PUBLIC, anon',
            func_name
          );
        END IF;
        RAISE NOTICE 'evt_auto_revoke_secdef: revoked EXECUTE on %.%(%) from PUBLIC, anon',
          'public', func_name, COALESCE(func_args, '');
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'evt_auto_revoke_secdef: could not revoke on %.%(%): %',
          'public', func_name, COALESCE(func_args, ''), SQLERRM;
      END;
    END IF;
  END LOOP;
END;
$function$
