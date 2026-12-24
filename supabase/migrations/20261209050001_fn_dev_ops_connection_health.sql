-- Rollback: supabase/rollbacks/20261209050001_rollback.sql
-- Liga db_connection_snapshots à tela /admin/infra-ops (DevRoute) por RPC dev-gated e fecha a leitura direta.
--
-- Medido em 2026-12-09: db_connection_snapshots tem 10.056 linhas, última captura 2026-10-13 17:10 UTC
-- (cron monitor-connections inativo desde a contenção de 2026-10-13); a tabela tinha a policy
-- dcs_select_authenticated USING (true) + GRANT amplo a authenticated, ou seja, qualquer usuário logado
-- (inclusive vendedor) lia top_users (papéis de banco e carga).
--
-- O que esta migration faz:
--   1) cria fn_dev_ops_connection_health(_minutes) SECURITY DEFINER, STABLE, search_path fixo, guarda
--      is_dev (42501 para os demais, mesmo padrão de fn_dev_ops_infra_telemetry); EXECUTE só authenticated
--      e service_role; devolve as últimas capturas da janela, mais recentes primeiro.
--   2) troca a policy dcs_select_authenticated por leitura restrita a is_admin_or_above.
-- NÃO reativa o cron monitor-connections: a pausa foi decisão de contenção; a tela mostra "sem dado
-- recente" enquanto ele estiver desligado e a reativação fica para decisão do dono.

CREATE OR REPLACE FUNCTION public.fn_dev_ops_connection_health(_minutes integer DEFAULT 180)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_minutes integer := GREATEST(LEAST(COALESCE(_minutes, 180), 10080), 5);
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'window_minutes', v_minutes,
    'latest_captured_at', (SELECT to_jsonb(max(s.captured_at)) FROM public.db_connection_snapshots s),
    'snapshots', COALESCE((
      SELECT jsonb_agg(to_jsonb(g) ORDER BY g.captured_at DESC)
      FROM (
        SELECT s.captured_at, s.total_conns, s.active_conns, s.idle_in_tx_conns,
               s.max_conns, s.usage_pct, s.top_users, s.alert_sent
        FROM public.db_connection_snapshots s
        WHERE s.captured_at >= now() - make_interval(mins => v_minutes)
        ORDER BY s.captured_at DESC
        LIMIT 500
      ) g
    ), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_ops_connection_health(integer) IS
  'Uso de conexões do banco (db_connection_snapshots) para /admin/infra-ops. Só papel dev (42501 para os demais). '
  'Devolve até 500 capturas da janela de _minutes minutos, mais recentes primeiro, e a data da última captura.';

REVOKE ALL ON FUNCTION public.fn_dev_ops_connection_health(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_dev_ops_connection_health(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_ops_connection_health(integer) TO authenticated, service_role;

DROP POLICY IF EXISTS dcs_select_authenticated ON public.db_connection_snapshots;
CREATE POLICY dcs_select_authenticated ON public.db_connection_snapshots
  FOR SELECT TO authenticated
  USING (public.is_admin_or_above((SELECT auth.uid())));
