CREATE OR REPLACE FUNCTION public.check_auth_config_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    result jsonb;
BEGIN
    SELECT jsonb_build_object(
        'is_supervisor_sd', (SELECT prosecdef FROM pg_proc JOIN pg_namespace ON pg_proc.pronamespace = pg_namespace.oid WHERE proname = 'is_supervisor_or_above' AND nspname = 'public'),
        'profiles_grant', (SELECT has_table_privilege('authenticated', 'public.profiles', 'SELECT')),
        'user_roles_grant', (SELECT has_table_privilege('authenticated', 'public.user_roles', 'SELECT'))
    ) INTO result;
    RETURN result;
END;
$function$
