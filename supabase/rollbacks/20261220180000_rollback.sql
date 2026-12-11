-- Rollback: 20261220180000_medallion_2_7_crons_kit_e_videos_asia_embutidos
-- Devolve os 3 crons de ficha de kit ao comando exato que tinham em produção em 10/12/2026 (sem fn_cron_safe_run)
-- e remove o agendamento dos vídeos embutidos da Asia. NÃO apaga linhas de product_videos já inseridas pela função
-- (dado de produto não se apaga); para tirá-las da vitrine use o fluxo de desativação com aprovação humana.
-- Só reverte se o comando atual ainda é o aplicado pela migration; qualquer outro comando é deixado como está.

DO $rb$
DECLARE
  v_jobid bigint;
  v_cmd   text;
  r       record;
BEGIN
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
      RAISE NOTICE 'ROLLBACK 20261220180000: job % não existe; pulando', r.jobname;
    ELSIF v_cmd = r.cmd_atual THEN
      RAISE NOTICE 'ROLLBACK 20261220180000: job % já no comando original; pulando', r.jobname;
    ELSIF v_cmd = r.cmd_novo THEN
      PERFORM cron.alter_job(v_jobid, command => r.cmd_atual);
    ELSE
      RAISE NOTICE 'ROLLBACK 20261220180000: job % tem comando diferente do aplicado pela migration; não alterado', r.jobname;
    END IF;
  END LOOP;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'asia-import-youtube-videos';
END
$rb$;
