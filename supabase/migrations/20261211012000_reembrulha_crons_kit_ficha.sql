-- Migration: 20261211012000_reembrulha_crons_kit_ficha
-- Rollback: supabase/rollbacks/20261211012000_rollback.sql
--
-- A 20261220180000 (Medallion 2.7) embrulhou kit-ficha-promote/parse-site/fetch em fn_cron_safe_run e consta
-- aplicada, mas na produção (lida em 13/12/2026, só leitura) os três jobs estão com jobid novo (567–569),
-- criados em 12/12 ~16:00 UTC junto com todos os jobids 555–623 (recriação em bloco), e sem o wrapper.
-- Reaplica só o embrulho, com as mesmas chaves de lock da 2.7 (9260283–9260285), sem mexer no schedule.
-- Não repete a trava de md5 da fn_cron_safe_run da 2.7, porque a 20261224200000 (#5334) mudou o corpo dela.
-- Idempotente: job já embrulhado é pulado; comando diferente do esperado -> RAISE (nada muda).

DO $mig$
DECLARE
  r record;
  v_jobid bigint;
  v_cmd text;
BEGIN
  IF to_regprocedure('public.fn_cron_safe_run(bigint,text,integer,text)') IS NULL THEN
    RAISE EXCEPTION 'fn_cron_safe_run(bigint,text,integer,text) não existe';
  END IF;

  FOR r IN
    SELECT * FROM (VALUES
      ('kit-ficha-promote'::text,
       $c$SELECT public.fn_promote_kit_ficha_staging();$c$::text,
       $c$SELECT public.fn_cron_safe_run(9260283::bigint, 'SELECT public.fn_promote_kit_ficha_staging();', 110000, 'kit-ficha-promote');$c$::text),
      ('kit-ficha-parse-site',
       $c$SELECT public.fn_parse_xbz_ficha_site_batch(p_limit := 50);$c$,
       $c$SELECT public.fn_cron_safe_run(9260284::bigint, 'SELECT public.fn_parse_xbz_ficha_site_batch(p_limit := 50);', 110000, 'kit-ficha-parse-site');$c$),
      ('kit-ficha-fetch',
       $c$SELECT public.fn_xbz_ficha_run_batch(10);$c$,
       $c$SELECT public.fn_cron_safe_run(9260285::bigint, 'SELECT public.fn_xbz_ficha_run_batch(10);', 110000, 'kit-ficha-fetch');$c$)
    ) AS t(jobname, cmd_atual, cmd_novo)
  LOOP
    SELECT jobid, command INTO v_jobid, v_cmd FROM cron.job WHERE jobname = r.jobname;
    IF v_jobid IS NULL THEN
      RAISE NOTICE 'job % não existe neste ambiente; pulando', r.jobname;
    ELSIF v_cmd = r.cmd_novo THEN
      RAISE NOTICE 'job % já está sob fn_cron_safe_run; pulando', r.jobname;
    ELSIF btrim(v_cmd) = r.cmd_atual THEN
      PERFORM cron.alter_job(v_jobid, command => r.cmd_novo);
      RAISE NOTICE 'job % (jobid %) embrulhado em fn_cron_safe_run', r.jobname, v_jobid;
    ELSE
      RAISE EXCEPTION 'job % (jobid %) tem comando inesperado: [%]; nada foi alterado', r.jobname, v_jobid, v_cmd;
    END IF;
  END LOOP;
END
$mig$;
