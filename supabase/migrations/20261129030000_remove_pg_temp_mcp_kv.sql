-- Migration: 20261129030000_remove_pg_temp_mcp_kv
-- P03/E066 -- fecha o achado de seguranca mais grave ainda aberto: 4 funcoes
-- SECURITY DEFINER da familia mcp_kv_* carregavam `pg_temp` no `search_path`.
--
-- Risco concreto: `pg_temp` resolve primeiro para nomes nao qualificados.
-- `public.mcp_kv_check_secret` le `vault.decrypted_secrets` e compara com o
-- segredo compartilhado; com `pg_temp` no caminho, um objeto temporario criado
-- na propria sessao (uma view `decrypted_secrets`, por exemplo) pode ser
-- resolvido no lugar do real e fazer a checagem devolver `true` sem o segredo
-- correto — o chamador passa a ler e escrever o KV.
--
-- As quatro funcoes qualificam explicitamente cada objeto (`public.mcp_kv`,
-- `vault.decrypted_secrets`, `extensions.digest`), entao remover `pg_temp` nao
-- muda nenhum caminho de resolucao legitimo. Nenhuma logica, assinatura,
-- privilegio ou definicao de negocio e alterada — apenas a lista do
-- `search_path`, via `ALTER FUNCTION ... SET` (nao recria a funcao).
--
-- A migration 20261128211500 espelhou no repo o estado medido em producao,
-- incluindo o `pg_temp` que ja existia; esta e a correcao.
--
-- Rollback: supabase/rollbacks/20261129030000_rollback.sql

DO $precondition$
DECLARE
  _faltando text;
BEGIN
  SELECT string_agg(sig, ', ') INTO _faltando
  FROM (
    VALUES
      ('public.mcp_kv_check_secret(text)'),
      ('public.mcp_kv_get(text,text)'),
      ('public.mcp_kv_set(text,text,jsonb)'),
      ('public.mcp_kv_try_lock(text,text,integer)')
  ) AS t(sig)
  WHERE to_regprocedure(sig) IS NULL;

  IF _faltando IS NOT NULL THEN
    RAISE EXCEPTION 'Precondition failed: funcoes ausentes -> %', _faltando;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('mcp_kv_check_secret','mcp_kv_get','mcp_kv_set','mcp_kv_try_lock')
      AND NOT p.prosecdef
  ) THEN
    RAISE EXCEPTION 'Precondition failed: mcp_kv_* deixou de ser SECURITY DEFINER; reauditar';
  END IF;
END
$precondition$;

ALTER FUNCTION public.mcp_kv_check_secret(text)
  SET search_path TO 'pg_catalog', 'vault', 'extensions', 'public';

ALTER FUNCTION public.mcp_kv_get(text, text)
  SET search_path TO 'public';

ALTER FUNCTION public.mcp_kv_set(text, text, jsonb)
  SET search_path TO 'public';

ALTER FUNCTION public.mcp_kv_try_lock(text, text, integer)
  SET search_path TO 'public';

DO $postcondition$
DECLARE
  _sobrando text;
  _sem_path text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO _sobrando
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('mcp_kv_check_secret','mcp_kv_get','mcp_kv_set','mcp_kv_try_lock')
    AND coalesce(array_to_string(p.proconfig, ','), '') ILIKE '%pg_temp%';

  IF _sobrando IS NOT NULL THEN
    RAISE EXCEPTION 'Postcondition failed: pg_temp ainda no search_path -> %', _sobrando;
  END IF;

  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO _sem_path
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('mcp_kv_check_secret','mcp_kv_get','mcp_kv_set','mcp_kv_try_lock')
    AND coalesce(array_to_string(p.proconfig, ','), '') NOT ILIKE '%search_path%';

  IF _sem_path IS NOT NULL THEN
    RAISE EXCEPTION 'Postcondition failed: search_path ausente -> %', _sem_path;
  END IF;
END
$postcondition$;