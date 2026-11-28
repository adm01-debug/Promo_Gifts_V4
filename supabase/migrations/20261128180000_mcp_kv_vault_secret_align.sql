-- Versiona o estado seguro já vigente em produção para as 4 funções mcp_kv_*.
--
-- Contexto (drift E40): 20260616161531_create_mcp_kv_token_store.sql grava o
-- segredo compartilhado em LITERAL dentro do corpo de cada função
-- (p_secret <> '<hash hardcoded>'). Em produção esse literal foi substituído
-- por public.mcp_kv_check_secret(), que compara por digest contra
-- vault.decrypted_secrets (name = 'mcp_kv_shared_secret_v2') — correção que
-- nunca foi versionada. Consequências: (a) o dump vivo diverge do replay de
-- migrations e o Gate E40 acusa drift permanente em toda PR; (b) o histórico
-- do repositório continua carregando o segredo; (c) mcp_kv_check_secret não
-- tinha definição em nenhuma migration, então um replay limpo criava funções
-- dependentes de um objeto inexistente.
--
-- Esta migration apenas ALINHA o repositório ao que já roda em produção.
-- NÃO altera comportamento: as definições abaixo são idênticas às vigentes no
-- banco canônico (pg_get_functiondef).

create or replace function public.mcp_kv_check_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public', 'vault', 'extensions'
as $function$
  select p_secret is not null
     and length(p_secret) = 64
     and coalesce(
          (select extensions.digest(p_secret, 'sha256')
                = extensions.digest(decrypted_secret, 'sha256')
             from vault.decrypted_secrets
            where name = 'mcp_kv_shared_secret_v2'),
          false);
$function$;

revoke all on function public.mcp_kv_check_secret(text) from public, anon, authenticated;
grant execute on function public.mcp_kv_check_secret(text) to postgres, service_role;

create or replace function public.mcp_kv_get(p_secret text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  return (select v from public.mcp_kv where k = p_key);
end;
$function$;

revoke all on function public.mcp_kv_get(text, text) from public, anon, authenticated;
grant execute on function public.mcp_kv_get(text, text) to postgres, service_role;

create or replace function public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  insert into public.mcp_kv(k, v, updated_at) values (p_key, p_value, now())
  on conflict (k) do update set v = excluded.v, updated_at = now();
end;
$function$;

revoke all on function public.mcp_kv_set(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.mcp_kv_set(text, text, jsonb) to postgres, service_role;

create or replace function public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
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
$function$;

revoke all on function public.mcp_kv_try_lock(text, text, integer) from public, anon, authenticated;
grant execute on function public.mcp_kv_try_lock(text, text, integer) to postgres, service_role;