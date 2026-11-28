CREATE OR REPLACE FUNCTION public.mcp_kv_check_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'vault', 'extensions', 'public', 'pg_temp'
AS $function$
  select p_secret is not null
     and length(p_secret) = 64
     and coalesce(
          (select extensions.digest(p_secret, 'sha256')
                = extensions.digest(decrypted_secret, 'sha256')
             from vault.decrypted_secrets
            where name = 'mcp_kv_shared_secret_v2'),
          false);
$function$
