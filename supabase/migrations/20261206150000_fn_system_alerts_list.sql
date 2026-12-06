-- Migration: 20261206150000_fn_system_alerts_list
-- Rollback: supabase/rollbacks/20261206150000_rollback.sql
--
-- Expõe public.v_system_alerts para a tela /admin/alertas.
--
-- Hoje a view detecta 7 problemas reais em produção (73 produtos ativos sem NCM,
-- 53 variantes sem fornecedor preferido, fornecedor sem sync há 77h, drift de
-- schema, 730 itens travados na fila de IA, 148 produtos sem foto, 4.873
-- variantes com estoque zero) e NINGUÉM vê: nenhuma página, hook ou edge
-- function lê a view.
--
-- Medido: `begin; set local role authenticated; select count(*) from
-- public.v_system_alerts; rollback;` → ERROR 42501 permission denied for view.
-- Roles com SELECT na view: service_role, postgres.
--
-- GRANT SELECT na view NÃO resolve: ela é security_invoker=true e lê
-- cron.job / cron.job_run_details, e authenticated não tem USAGE no schema cron
-- (`set local role authenticated; select count(*) from cron.job` → 42501
-- permission denied for schema cron). Por isso a saída é RPC SECURITY DEFINER
-- com o gate de papel dentro da função — mesmo padrão de
-- public.fn_system_health_overview().
--
-- A view continua fechada: nenhum GRANT SELECT é concedido aqui.

CREATE OR REPLACE FUNCTION public.fn_system_alerts_list()
RETURNS TABLE (
  codigo      text,
  severidade  text,
  mensagem    text,
  detalhe     text,
  apurado_em  timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.is_admin_or_above((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'acesso restrito a administradores' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT a.codigo, a.severidade, a.mensagem, a.detalhe, a.detected_at
  FROM public.v_system_alerts a;
END;
$function$;

COMMENT ON FUNCTION public.fn_system_alerts_list() IS
  'Alertas acionaveis de public.v_system_alerts para /admin/alertas. SECURITY DEFINER porque a view tem SELECT so para postgres/service_role e le o schema cron, onde authenticated nao tem USAGE; o gate de papel (is_admin_or_above = supervisor+) fica dentro da funcao. A coluna apurado_em e now() da consulta (a view nao guarda quando o problema comecou), por isso nao se chama detected_at.';

REVOKE ALL ON FUNCTION public.fn_system_alerts_list() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_system_alerts_list() TO authenticated;

-- anon nao executa ------------------------------------------------------------
-- O schema public tem default ACL de supabase_admin com `anon=X` para funcao
-- nova (pg_default_acl), e `REVOKE ... FROM PUBLIC` NAO remove grant nominal
-- de role — foi exatamente o P1 da 20261204150000, corrigido pela
-- 20261205013000 e apontado pelo gate scripts/check-secdef-anon-drift.mjs.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.fn_system_alerts_list() FROM anon;
  END IF;
END$$;
