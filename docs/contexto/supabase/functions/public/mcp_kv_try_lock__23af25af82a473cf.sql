CREATE OR REPLACE FUNCTION public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_now timestamptz := now();
  v_rows int;
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'unauthorized';
  end if;
  update public.mcp_kv
     set lock_until = v_now + make_interval(secs => p_ttl_seconds)
   where k = p_key
     and (lock_until is null or lock_until < v_now);
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$function$
