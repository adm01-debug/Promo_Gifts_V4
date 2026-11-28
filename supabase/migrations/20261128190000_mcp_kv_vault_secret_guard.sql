-- Espelha em migrations o estado que ja existe no catalogo vivo de producao.
--
-- Origem: o resíduo do Gate E40 (artifact schema-reconciliation-evidence do run
-- 46175371976, PR #4212) trouxe 4 funcoes cujo estado no banco difere do replay:
--
--   mcp_kv_check_secret  -> NAO existe em nenhum arquivo de supabase/migrations/
--   mcp_kv_get           -> corpo compara `p_secret <> '<literal>'` hardcoded
--   mcp_kv_set           -> mesmo segredo hardcoded
--   mcp_kv_try_lock      -> mesmo segredo hardcoded
--
-- Ou seja: alguem trocou o segredo em texto claro por uma leitura do Vault
-- (vault.decrypted_secrets / mcp_kv_shared_secret_v2) aplicando direto em
-- producao, sem migration. O banco esta MELHOR que o repositorio — o segredo
-- saiu do codigo (regra 8 do CLAUDE.md: segredo nunca em codigo/commit).
-- Esta migration so alinha o repositorio ao banco; nao muda o banco.
--
-- Idempotente: `create or replace` das 4 funcoes com a definicao vigente.

create or replace function public.mcp_kv_check_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, vault, extensions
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

create or replace function public.mcp_kv_get(p_secret text, p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  return (select v from public.mcp_kv where k = p_key);
end;
$function$;

create or replace function public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  insert into public.mcp_kv(k, v, updated_at) values (p_key, p_value, now())
  on conflict (k) do update set v = excluded.v, updated_at = now();
end;
$function$;

create or replace function public.mcp_kv_try_lock(p_secret text, p_key text, p_ttl_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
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
