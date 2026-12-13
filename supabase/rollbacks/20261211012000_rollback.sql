-- Rollback: 20261211012000_reembrulha_crons_kit_ficha
-- Devolve o comando sem wrapper que estava na produção em 13/12/2026.
DO $rb$
DECLARE r record; v_jobid bigint;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('kit-ficha-promote'::text, $c$SELECT public.fn_promote_kit_ficha_staging();$c$::text),
    ('kit-ficha-parse-site', $c$SELECT public.fn_parse_xbz_ficha_site_batch(p_limit := 50);$c$),
    ('kit-ficha-fetch', $c$SELECT public.fn_xbz_ficha_run_batch(10);$c$)
  ) AS t(jobname, cmd) LOOP
    SELECT jobid INTO v_jobid FROM cron.job WHERE jobname = r.jobname;
    IF v_jobid IS NOT NULL THEN PERFORM cron.alter_job(v_jobid, command => r.cmd); END IF;
  END LOOP;
END
$rb$;
