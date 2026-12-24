-- Migration: 20261209210001_infra_ops_index_usage_ingestion_health
-- Liga duas funções de diagnóstico à tela /admin/infra-ops (DevRoute) por wrappers dev-gated.
--
-- Rollback: supabase/rollbacks/20261209210001_rollback.sql
-- (DROP dos dois wrappers e devolve o EXECUTE de anon em fn_index_usage_report; nenhum dado é tocado.)
--
-- Por quê: fn_index_usage_report() (relatório de uso de índices, só leitura, SECURITY INVOKER) e
-- fn_ingestion_health() (último run de ingestão por fornecedor/feed, SECURITY DEFINER só service_role)
-- não tinham chamador. A tela Infra do Banco passa a mostrá-las, mesmo padrão de
-- fn_dev_ops_infra_telemetry (20261126052000): guarda is_dev(auth.uid()) -> 42501 dentro da função.
--
-- fn_dev_index_usage_report(_top, _only_review): devolve os maiores índices (por tamanho), por padrão só os
--   marcados AVALIAR (sem uso). Nada é apagado: o COMMENT original da função diz "NUNCA dropar automaticamente".
-- fn_dev_ingestion_health(): repassa fn_ingestion_health() só para dev; fn_ingestion_health segue sem
--   EXECUTE para authenticated.
-- Higiene: REVOKE EXECUTE de anon em fn_index_usage_report (não tem chamador; lê só catálogo estatístico).

CREATE OR REPLACE FUNCTION public.fn_dev_index_usage_report(
  _top integer DEFAULT 50,
  _only_review boolean DEFAULT true
)
RETURNS TABLE(
  tabela text,
  indice text,
  tamanho text,
  scans bigint,
  tipo text,
  recomendacao text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_top integer := GREATEST(LEAST(COALESCE(_top, 50), 200), 1);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT r.tabela, r.indice, r.tamanho, r.scans, r.tipo, r.recomendacao
  FROM public.fn_index_usage_report() WITH ORDINALITY AS r(tabela, indice, tamanho, scans, tipo, recomendacao, ord)
  WHERE (NOT COALESCE(_only_review, true)) OR r.recomendacao LIKE 'AVALIAR%'
  ORDER BY r.ord
  LIMIT v_top;
END;
$$;

COMMENT ON FUNCTION public.fn_dev_index_usage_report(integer, boolean) IS
  'Uso de índices do schema public para a tela /admin/infra-ops. Só papel dev (42501 para os demais). '
  'Somente leitura: nada é apagado automaticamente. _only_review=true (padrão) devolve só os marcados AVALIAR.';

REVOKE ALL ON FUNCTION public.fn_dev_index_usage_report(integer, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_dev_index_usage_report(integer, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_index_usage_report(integer, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.fn_dev_ingestion_health()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN public.fn_ingestion_health();
END;
$$;

COMMENT ON FUNCTION public.fn_dev_ingestion_health() IS
  'Saúde da esteira de ingestão (último run por fornecedor/feed + corridas e falhas em 24h) para a tela '
  '/admin/infra-ops. Só papel dev (42501 para os demais). Repassa fn_ingestion_health(), que segue sem '
  'EXECUTE para authenticated.';

REVOKE ALL ON FUNCTION public.fn_dev_ingestion_health() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_dev_ingestion_health() FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_ingestion_health() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.fn_index_usage_report() FROM anon;
REVOKE EXECUTE ON FUNCTION public.fn_index_usage_report() FROM PUBLIC;
