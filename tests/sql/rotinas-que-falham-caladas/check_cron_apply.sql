-- FASE A: conferencias apos aplicar a migration com pg_cron real (imagem supabase/postgres).
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: %', p_msg; END IF;
  RAISE NOTICE 'ok: %', p_msg;
END $$;

DO $$
DECLARE j record;
BEGIN
  SELECT * INTO j FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas';
  PERFORM pg_temp.ok(j.jobid IS NOT NULL, 'agenda: monitor-rotinas-agendadas agendado');
  PERFORM pg_temp.ok(j.schedule = '8 * * * *', 'agenda: schedule 8 * * * * -> ' || j.schedule);
  PERFORM pg_temp.ok(j.active IS TRUE, 'agenda: monitor ativo');
  PERFORM pg_temp.ok(j.command LIKE 'SELECT public.fn_cron_safe_run(9261227::bigint, $q$SELECT public.fn_monitor_rotinas_agendadas();$q$, 60000, ''monitor-rotinas'');', 'agenda: comando protegido pelo fn_cron_safe_run -> ' || j.command);
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE jobname = 'monitor-rotinas-agendadas') = 1, 'agenda: nao duplica o monitor');

  FOR j IN SELECT * FROM (VALUES
    ('cleanup-security-logs', '9 3 * * *'), ('sm-url-map-rebuild', '12 3 * * *'), ('vacuum-request-rate-limits', '18 3 * * *'), ('daily-expire-quotes', '22 3 * * *'),
    ('magazine-partition-maintenance', '8 4 * * *'), ('supplier-history-partition-maintenance', '12 4 * * *'),
    ('process-pending-products', '27 * * * *'), ('preco-conferido-api', '43 * * * *'), ('cleanup-request-rate-limits', '30 * * * *'),
    ('magazine-view-rollup-hourly', '21 * * * *'), ('novelties-safeguard-hourly', '58 * * * *')
  ) AS t(jobname, esperado) LOOP
    PERFORM pg_temp.ok((SELECT schedule FROM cron.job WHERE cron.job.jobname = j.jobname) = j.esperado, format('stagger: %s -> %s (veio %s)', j.jobname, j.esperado, (SELECT schedule FROM cron.job WHERE cron.job.jobname = j.jobname)));
  END LOOP;
  PERFORM pg_temp.ok((SELECT schedule FROM cron.job WHERE jobname = 'purge-spr-history-daily') = '30 3 * * *', 'stagger: purge-spr-history-daily mantem o horario antigo');
  PERFORM pg_temp.ok((SELECT schedule FROM cron.job WHERE jobname = 'cleanup-webhook-delivery-locks-hourly') = '47 * * * *', 'stagger: cleanup-webhook-delivery-locks-hourly mantem o horario antigo');
  PERFORM pg_temp.ok((SELECT schedule FROM cron.job WHERE jobname = 'refresh-mv-supplier-reliability') = '23 * * * *', 'stagger: refresh-mv-supplier-reliability mantem o horario antigo');
  PERFORM pg_temp.ok((SELECT schedule FROM cron.job WHERE jobname = 'cleanup-expired-auth-sessions') = '0 4 * * *', 'stagger: cleanup-expired-auth-sessions mantem o horario antigo');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE schedule = '30 3 * * *') = 1, 'stagger: 30 3 * * * fica com 1 job');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE schedule = '0 4 * * *') = 1, 'stagger: 0 4 * * * fica com 1 job');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE schedule = '47 * * * *') = 1, 'stagger: 47 * * * * fica com 1 job');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE schedule = '23 * * * *') = 1, 'stagger: 23 * * * * fica com 1 job');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job WHERE schedule = '5 * * * *') = 0, 'stagger: 5 * * * * fica sem o amontoado');
  PERFORM pg_temp.ok((SELECT count(*) FROM cron.job) = 16, 'stagger: total de jobs nao muda (15 antigos + monitor) -> ' || (SELECT count(*) FROM cron.job));
  PERFORM pg_temp.ok((SELECT count(*) FROM (SELECT schedule FROM cron.job WHERE schedule ~ '^[0-9]+ [0-9]+ \* \* \*$' GROUP BY 1 HAVING count(*) > 1) x) = 0, 'stagger: nenhum horario diario amontoado');

  PERFORM pg_temp.ok((SELECT count(*) FROM pg_proc WHERE oid IN ('public.fn_monitor_rotinas_agendadas()'::regprocedure, 'public.fn_cron_tol_secs(text)'::regprocedure, 'public.fn_cron_intervalo(text)'::regprocedure)) = 3, 'objetos: 3 funcoes do monitor');
  PERFORM pg_temp.ok((SELECT relrowsecurity AND relkind = 'r' FROM pg_class WHERE oid = 'public.cron_monitor_estado'::regclass), 'objetos: tabela cron_monitor_estado com RLS');
  PERFORM pg_temp.ok(NOT has_table_privilege('anon', 'public.cron_monitor_estado', 'select, insert, update, delete'), 'objetos: anon sem privilegio na tabela');
  PERFORM pg_temp.ok(NOT has_function_privilege('anon', 'public.fn_cron_tol_secs(text)', 'execute'), 'objetos: anon sem EXECUTE');
  PERFORM pg_temp.ok(NOT has_function_privilege('authenticated', 'public.fn_cron_intervalo(text)', 'execute'), 'objetos: authenticated sem EXECUTE');
END $$;
\echo 'CHECK APPLY: OK'