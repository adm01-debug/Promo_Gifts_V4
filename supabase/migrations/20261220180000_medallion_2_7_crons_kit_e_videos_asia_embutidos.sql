-- Rollback: supabase/rollbacks/20261220180000_rollback.sql
-- Medallion 2.7 (itens aprovados 1 e 3): crons de ficha de kit sob fn_cron_safe_run + agenda dos vídeos embutidos da Asia.
--
-- Causa (leitura em produção em 10/12/2026):
--   (1) Os crons 283 `kit-ficha-promote`, 284 `kit-ficha-parse-site` e 285 `kit-ficha-fetch` chamam a função crua,
--       sem advisory lock nem rótulo: se uma execução passar do intervalo, a próxima empilha por cima.
--       O 285 faz HTTP síncrono (extensions.http para r.jina.ai, CURLOPT_TIMEOUT 45 s por chamada, até 2 chamadas por SKU).
--   (2) `fn_asia_import_youtube_videos()` já insere o embed do YouTube de `supplier_products_raw.site_data.video_embed_urls`
--       em `product_videos` (cloudflare_status = 'youtube', miniatura img.youtube.com), mas NENHUM cron a chama.
--       Decisão do dono (10/12, plano 2.7): exibir o vídeo embutido do YouTube; sem Cloudflare Stream, sem uploader, sem R2.
--
-- O que faz (somente cron.job; nenhuma função é redefinida, nenhuma linha de produto é tocada pela migration):
--   1. Embrulha os 3 comandos atuais em `public.fn_cron_safe_run(<chave>, '<comando atual>', <timeout>, '<rótulo>')`.
--      Só altera se o comando ainda é EXATAMENTE o lido em produção; comando diferente => RAISE (nada é sobrescrito às cegas).
--      Já no alvo => NOTICE. Job inexistente (ambiente de replay do drift-check, que não tem cron) => NOTICE e segue.
--      O schedule de cada job NÃO muda.
--   2. Agenda `asia-import-youtube-videos` (1x/dia, 10:08 UTC) sob o wrapper, por nome (cron.schedule é upsert por jobname).
--
-- Chaves de advisory lock (faixa livre 9260000-9260999; nenhuma em uso em produção):
--   9260283 kit-ficha-promote | 9260284 kit-ficha-parse-site | 9260285 kit-ficha-fetch | 9260290 asia-import-youtube-videos
--
-- Timeout (p_timeout_ms): medido pelo schedule. 283 roda de hora em hora (:38), 284 de hora em hora das 01 às 08 UTC (:33),
--   285 a cada 3 h (01, 04, 07 UTC, :12): em todos o intervalo é >= 1 h, então nenhuma execução legítima se sobrepõe à próxima.
--   O teto REAL é o statement_timeout do servidor (120 s): `SET LOCAL` dentro do wrapper não rearma o timer do statement em
--   curso (mesma conclusão de CRON-005, 20261114120100). Por isso 283/284/285 usam 110000 ms, abaixo dos 120 s, para o wrapper
--   rotular o estouro em vez de o servidor cortar sem rótulo. O comportamento de tempo dos três NÃO muda (só ganha lock e rótulo).
--   O job de vídeos usa o padrão CRON-005 (`SET statement_timeout = '300s';` antes do wrapper, 290000 ms): a 1ª execução insere
--   até ~1.623 embeds e cada produto é achado por `upper(p.supplier_reference)`, expressão que não usa o índice
--   uq_products_supplier_ref; as execuções seguintes só pulam o que já existe.
--
-- Horário do job de vídeos: 10:08 UTC, depois da janela noturna de scrapers (01-08 UTC) que alimenta `site_data`, 30 min depois
--   de refresh-all-materialized-views (09:38) e sem nenhum outro job diário às 10h. Não há minuto livre a 20 min de TODOS os jobs
--   horários (:25 harvest SPOT, :38 kit-ficha-promote, :40 fast-sync SPOT, :47 process-pending, :52 asia-stock-sync, :53 xbz-stock-sync):
--   :08 fica a 15 min do :53 e a 17 min do :25, e o único job no minuto vizinho é send-scheduled-reports (:10, leve).
--
-- Efeito colateral conhecido de fn_asia_import_youtube_videos (trigger trg_single_primary_video / ensure_single_primary_video):
--   cada embed inserido entra com is_primary = true e a trigger põe is_primary = false nos OUTROS vídeos do mesmo produto.
--   Não apaga nem desativa nada; o produto fica com um único vídeo primário.
--
-- Trava de deriva: o wrapper e a função de vídeos precisam ter o md5 do pg_get_functiondef lido em produção em 10/12/2026
--   (o corpo revisado para este plano); se divergir, aborta.

DO $mig$
DECLARE
  c_safe_sig   constant text := 'public.fn_cron_safe_run(bigint,text,integer,text)';
  c_safe_md5   constant text := '4536ef251928bd8c57f000ead3ad9579';
  c_yt_sig     constant text := 'public.fn_asia_import_youtube_videos()';
  c_yt_md5     constant text := '1f8de05a091aeacf4fdff0b93243b9af';
  v_oid        oid;
  v_jobid      bigint;
  v_cmd        text;
  v_sched      text;
  r            record;
BEGIN
  -- trava de deriva: wrapper
  v_oid := to_regprocedure(c_safe_sig);
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'MEDALLION-2.7: % não existe', c_safe_sig;
  END IF;
  IF md5(pg_get_functiondef(v_oid)) <> c_safe_md5 THEN
    RAISE EXCEPTION 'MEDALLION-2.7: % mudou desde a revisão (md5 % <> %); reler o corpo vivo antes de aplicar',
      c_safe_sig, md5(pg_get_functiondef(v_oid)), c_safe_md5;
  END IF;

  -- trava de deriva: função de vídeos (corpo revisado: só lê site_data e insere embed do YouTube em product_videos)
  v_oid := to_regprocedure(c_yt_sig);
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'MEDALLION-2.7: % não existe', c_yt_sig;
  END IF;
  IF md5(pg_get_functiondef(v_oid)) <> c_yt_md5 THEN
    RAISE EXCEPTION 'MEDALLION-2.7: % mudou desde a revisão (md5 % <> %); reler o corpo vivo antes de agendar',
      c_yt_sig, md5(pg_get_functiondef(v_oid)), c_yt_md5;
  END IF;

  -- 1) crons 283 / 284 / 285: embrulhar o comando atual, sem mexer no schedule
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
      RAISE NOTICE 'MEDALLION-2.7: job % não existe neste ambiente; pulando', r.jobname;
    ELSIF v_cmd = r.cmd_novo THEN
      RAISE NOTICE 'MEDALLION-2.7: job % já está sob fn_cron_safe_run; pulando', r.jobname;
    ELSIF v_cmd = r.cmd_atual THEN
      PERFORM cron.alter_job(v_jobid, command => r.cmd_novo);
      RAISE NOTICE 'MEDALLION-2.7: job % (jobid %) embrulhado em fn_cron_safe_run', r.jobname, v_jobid;
    ELSE
      RAISE EXCEPTION 'MEDALLION-2.7: job % (jobid %) tem comando diferente do lido em produção em 10/12/2026: [%]; nada foi alterado',
        r.jobname, v_jobid, v_cmd;
    END IF;
  END LOOP;

  -- 2) vídeos embutidos da Asia: agendar por nome, sob o wrapper (padrão CRON-005 para o teto de tempo)
  SELECT jobid, command, schedule INTO v_jobid, v_cmd, v_sched FROM cron.job WHERE jobname = 'asia-import-youtube-videos';
  IF v_jobid IS NOT NULL
     AND v_sched = '8 10 * * *'
     AND v_cmd = $c$SET statement_timeout = '300s'; SELECT public.fn_cron_safe_run(9260290::bigint, 'SELECT public.fn_asia_import_youtube_videos();', 290000, 'asia-youtube-videos');$c$
  THEN
    RAISE NOTICE 'MEDALLION-2.7: job asia-import-youtube-videos já agendado; pulando';
  ELSE
    PERFORM cron.schedule(
      'asia-import-youtube-videos',
      '8 10 * * *',
      $c$SET statement_timeout = '300s'; SELECT public.fn_cron_safe_run(9260290::bigint, 'SELECT public.fn_asia_import_youtube_videos();', 290000, 'asia-youtube-videos');$c$
    );
    RAISE NOTICE 'MEDALLION-2.7: job asia-import-youtube-videos agendado (10:08 UTC)';
  END IF;
END
$mig$;
