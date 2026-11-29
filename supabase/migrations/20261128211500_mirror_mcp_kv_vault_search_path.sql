-- Migration: 20261128211500_mirror_mcp_kv_vault_search_path
-- P-11 / E12 - espelha no repo o estado REAL das funcoes mcp_kv_* em producao.
--
-- Causa (medida no catalogo em 2026-11-28):
--   1. `mcp_kv_check_secret(text)` existe em producao (SECURITY DEFINER, le
--      `vault.decrypted_secrets`) e NAO existe em nenhuma migration nem no
--      baseline. Foi criada direto no banco.
--   2. `mcp_kv_get`, `mcp_kv_set` e `mcp_kv_try_lock` foram reescritas em
--      producao para validar o segredo via Vault (`mcp_kv_check_secret`) em vez
--      do segredo literal. A versao que o replay reproduz (baseline L66614)
--      ainda traz o segredo HARDCODED.
--   (P03) As tres funcoes estavam com `search_path = public`, sem `pg_catalog`
--      e a quarta com `pg_catalog, public, vault, extensions`.
--      Este arquivo espelha o corpo REAL e, no mesmo passo, HARDENA o
--      `search_path` para `pg_catalog, pg_temp` (P03 + E066): alem de
--      remover o `pg_temp` implicito, o E066 do preflight recusa SECURITY
--      DEFINER sem `pg_temp` explicito. Sem mudanca de semantica no corpo.
--
-- Efeito do desvio: o job E40 (schema drift) reprova toda PR. O replay das
-- migrations produz o segredo hardcoded e producao tem a checagem via Vault.
-- Como o E40 alimenta o check obrigatorio "Gate Final - Deploy Ready", nenhuma
-- PR consegue entrar em main. Alem disso, uma reconstrucao do banco a partir do
-- repo reintroduziria a credencial literal.
--
-- Esta migration NAO altera producao: reescreve exatamente o que ja esta la
-- (mesmo corpo, mesma linguagem, mesmo search_path, mesma ACL). O objetivo e
-- fazer o replay convergir com o remoto e zerar o drift.
--
-- Seguranca: o segredo antigo foi verificado como REVOGADO
-- (`mcp_kv_check_secret('<valor antigo>')` = false) e o Vault ja possui
-- `mcp_kv_shared_secret_v2`. Nenhum segredo e escrito aqui.
--
-- Rollback: supabase/rollbacks/20261128211500_rollback.sql
-- approved-by: adm01-debug
--
-- Verificacao pos-apply (esperado: nenhuma linha de diff):
--   supabase db diff --linked --schema public   (job E40 do Deploy Gates)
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
$function$;

CREATE OR REPLACE FUNCTION public.mcp_kv_get(p_secret text, p_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  return (select v from public.mcp_kv where k = p_key);
end;
$function$;

CREATE OR REPLACE FUNCTION public.mcp_kv_set(p_secret text, p_key text, p_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if not public.mcp_kv_check_secret(p_secret) then
    raise exception 'forbidden';
  end if;
  insert into public.mcp_kv(k, v, updated_at) values (p_key, p_value, now())
  on conflict (k) do update set v = excluded.v, updated_at = now();
end;
$function$;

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
$function$;

-- ACL restaurada ao estado medido em pg_proc.proacl (o event trigger
-- evt_auto_revoke_secdef_public_execute revoga EXECUTE de PUBLIC/anon em todo
-- DDL de funcao em public).
REVOKE ALL ON FUNCTION public.mcp_kv_check_secret(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mcp_kv_get(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mcp_kv_set(text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mcp_kv_try_lock(text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mcp_kv_check_secret(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mcp_kv_get(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mcp_kv_set(text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.mcp_kv_try_lock(text, text, integer) TO service_role;