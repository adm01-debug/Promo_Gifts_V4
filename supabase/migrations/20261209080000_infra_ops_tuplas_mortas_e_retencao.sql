-- Migration: 20261209080000_infra_ops_tuplas_mortas_e_retencao
-- Rollback: supabase/rollbacks/20261209080000_rollback.sql
--
-- Por que (órfãos fn_vacuum_high_dead_tuples, cleanup_old_telemetry, cleanup_rate_limits,
--   purge_old_rate_limits, cleanup_expired_collection_trash):
--   * fn_vacuum_high_dead_tuples só devolvia a mensagem fixa 'VACUUM agendado via cron' e
--     nenhum chamador a usava; o VACUUM real roda direto no cron vacuum-high-dead-tuples
--     (VACUUM ANALYZE nas 4 tabelas abaixo). O valor útil é VER as tuplas mortas.
--   * A limpeza de frontend_telemetry, request_rate_limits e collection_items_trash nunca
--     foi agendada (ver 20261209080003). A tela precisa mostrar o acúmulo e a última limpeza.
--
-- O que muda: fn_dev_ops_infra_telemetry(integer, integer) ganha duas chaves novas, sem
--   alterar as cinco existentes (assinatura, volatilidade, guarda is_dev e grants iguais):
--   * dead_tuples: pg_stat_user_tables das 4 tabelas do cron vacuum-high-dead-tuples
--     (mv_product_images_audit, mv_stock_rupture_alert, stock_snapshots, stock_daily_summary).
--   * retention: por tabela com limpeza agendada, total de linhas, linha mais antiga,
--     linhas já vencidas (acúmulo pendente) e agenda/última execução do job em cron.job.
--   Consumida por /admin/infra-ops (AdminInfraOpsPage, DevRoute).
-- search_path: public, pg_catalog, pg_temp (pg_temp por último; o preflight E066 do db-apply-migration exige pg_temp em SECURITY DEFINER).
-- Corpo anterior idêntico ao vivo em 2026-12-09 (md5 de prosrc conferido).

CREATE OR REPLACE FUNCTION public.fn_dev_ops_infra_telemetry(_days integer DEFAULT 30, _top integer DEFAULT 15)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_days integer := GREATEST(LEAST(COALESCE(_days, 30), 365), 1);
  v_top integer := GREATEST(LEAST(COALESCE(_top, 15), 50), 1);
  v_since timestamptz := now() - make_interval(days => v_days);
  v_size_at timestamptz;
  v_pgss_at timestamptz;
  v_wrap_at timestamptz;
BEGIN
  IF v_uid IS NULL OR NOT public.is_dev(v_uid) THEN
    RAISE EXCEPTION 'forbidden: requer papel dev' USING ERRCODE = '42501';
  END IF;

  SELECT max(captured_at) INTO v_size_at FROM ops.table_size_history;
  SELECT max(captured_at) INTO v_pgss_at FROM ops.pgss_history;
  SELECT max(captured_at) INTO v_wrap_at FROM ops.wraparound_monitor_log;

  RETURN jsonb_build_object(
    'window_days', v_days,
    'captured_at', jsonb_build_object(
      'table_size', to_jsonb(v_size_at),
      'pgss', to_jsonb(v_pgss_at),
      'wraparound', to_jsonb(v_wrap_at)
    ),
    'table_growth', COALESCE((
      SELECT jsonb_agg(to_jsonb(g) ORDER BY g.delta_bytes DESC)
      FROM (
        SELECT l.schema_name, l.table_name,
               f.total_bytes AS first_bytes,
               l.total_bytes AS last_bytes,
               (l.total_bytes - f.total_bytes) AS delta_bytes,
               l.live_tup,
               f.captured_at AS first_captured_at,
               l.captured_at AS last_captured_at
        FROM (
          SELECT DISTINCT ON (h.schema_name, h.table_name)
                 h.schema_name, h.table_name, h.total_bytes, h.captured_at
          FROM ops.table_size_history h
          WHERE h.captured_at >= v_since
          ORDER BY h.schema_name, h.table_name, h.captured_at ASC
        ) f
        JOIN (
          SELECT DISTINCT ON (h.schema_name, h.table_name)
                 h.schema_name, h.table_name, h.total_bytes, h.live_tup, h.captured_at
          FROM ops.table_size_history h
          WHERE h.captured_at >= v_since
          ORDER BY h.schema_name, h.table_name, h.captured_at DESC
        ) l USING (schema_name, table_name)
        ORDER BY (l.total_bytes - f.total_bytes) DESC
        LIMIT v_top
      ) g
    ), '[]'::jsonb),
    'pgss_summary', COALESCE((
      SELECT jsonb_build_object(
        'labels', count(DISTINCT COALESCE(p.fn_name, 'queryid ' || p.queryid::text)),
        'calls', COALESCE(sum(p.calls), 0),
        'total_exec_time', COALESCE(sum(p.total_exec_time), 0)
      )
      FROM ops.pgss_history p
      WHERE p.captured_at = v_pgss_at
    ), '{}'::jsonb),
    'pgss_top', COALESCE((
      SELECT jsonb_agg(to_jsonb(p) ORDER BY p.total_exec_time DESC)
      FROM (
        SELECT COALESCE(p.fn_name, 'queryid ' || p.queryid::text) AS label,
               p.fn_name, p.queryid, p.calls, p.total_exec_time,
               p.mean_exec_time, p.max_exec_time
        FROM ops.pgss_history p
        WHERE p.captured_at = v_pgss_at
        ORDER BY p.total_exec_time DESC
        LIMIT v_top
      ) p
    ), '[]'::jsonb),
    'wraparound', COALESCE((
      SELECT jsonb_agg(to_jsonb(w) ORDER BY w.metric, w.value_pct DESC NULLS LAST, w.object_name)
      FROM (
        SELECT DISTINCT ON (w.metric, w.object_name)
               w.metric, w.object_name, w.value_numeric, w.value_pct, w.unit
        FROM ops.wraparound_monitor_log w
        WHERE w.captured_at = v_wrap_at
        ORDER BY w.metric, w.object_name, w.captured_at DESC
      ) w
    ), '[]'::jsonb),
    'dead_tuples', COALESCE((
      SELECT jsonb_agg(to_jsonb(d) ORDER BY d.tabela)
      FROM (
        SELECT s.relname AS tabela, s.n_live_tup, s.n_dead_tup,
               s.last_autovacuum, s.last_vacuum
        FROM pg_stat_user_tables s
        WHERE s.schemaname = 'public'
          AND s.relname IN ('mv_product_images_audit', 'mv_stock_rupture_alert',
                            'stock_snapshots', 'stock_daily_summary')
      ) d
    ), '[]'::jsonb),
    'retention', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'tabela', t.tabela,
               'janela', t.janela,
               'job', t.job,
               'registros', t.registros,
               'mais_antigo', t.mais_antigo,
               'vencidos', t.vencidos,
               'agenda', j.schedule,
               'ativo', j.active,
               'ultima_execucao', lr.end_time,
               'ultimo_status', lr.status
             ) ORDER BY t.tabela)
      FROM (
        SELECT 'frontend_telemetry'::text AS tabela, '30 dias'::text AS janela,
               'frontend-telemetry-retention'::text AS job,
               (SELECT count(*) FROM public.frontend_telemetry) AS registros,
               (SELECT min(created_at) FROM public.frontend_telemetry) AS mais_antigo,
               (SELECT count(*) FROM public.frontend_telemetry
                 WHERE created_at < now() - interval '30 days') AS vencidos
        UNION ALL
        SELECT 'request_rate_limits', '24 horas',
               'cleanup-request-rate-limits',
               (SELECT count(*) FROM public.request_rate_limits),
               (SELECT min(window_start) FROM public.request_rate_limits),
               (SELECT count(*) FROM public.request_rate_limits
                 WHERE window_start < now() - interval '1 day'
                   AND (blocked_until IS NULL OR blocked_until < now()))
        UNION ALL
        SELECT 'collection_items_trash', '30 dias (TTL por item)',
               'cleanup-expired-collections-trash',
               (SELECT count(*) FROM public.collection_items_trash),
               (SELECT min(expires_at) FROM public.collection_items_trash),
               (SELECT count(*) FROM public.collection_items_trash
                 WHERE expires_at < now())
      ) t
      LEFT JOIN cron.job j ON j.jobname = t.job
      LEFT JOIN LATERAL (
        SELECT d.status, d.end_time
        FROM cron.job_run_details d
        WHERE d.jobid = j.jobid
        ORDER BY d.start_time DESC
        LIMIT 1
      ) lr ON true
    ), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.fn_dev_ops_infra_telemetry(integer, integer) IS
  'Telemetria operacional interna (schema ops: E30 table_size_history, E40 pgss_history, E33 wraparound_monitor_log) '
  'mais dead_tuples (pg_stat_user_tables das 4 tabelas do cron vacuum-high-dead-tuples) e retention (acúmulo e última '
  'limpeza das tabelas de log com retenção agendada) para a tela /admin/infra-ops. Só papel dev (42501 para os '
  'demais). O schema ops segue deny-all e sem GRANT a anon/authenticated; esta RPC devolve apenas agregados.';

REVOKE ALL ON FUNCTION public.fn_dev_ops_infra_telemetry(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_dev_ops_infra_telemetry(integer, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_dev_ops_infra_telemetry(integer, integer) TO authenticated;

-- fn_vacuum_high_dead_tuples fica sem chamador e sem exposição (só service_role): a telemetria acima
-- a substitui. O VACUUM real continua no cron vacuum-high-dead-tuples.
COMMENT ON FUNCTION public.fn_vacuum_high_dead_tuples() IS
  'DEPRECADA (2026-12-09): relatório fixo que não executa VACUUM. O VACUUM roda direto no cron '
  'vacuum-high-dead-tuples; as tuplas mortas são exibidas em /admin/infra-ops via fn_dev_ops_infra_telemetry (dead_tuples).';
