-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Reativar o cron xbz-image-uploader.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Obsoleto pela mesma cadeia: o job nao existe mais e a funcao de negocio e feita por
-- xbz-image-cycle. Reativar um job inexistente seria no-op vazio; o arquivo permanece como
-- registro de que a decisao foi tomada e revertida por outra via.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261027234500_reactivate_xbz_image_uploader_cron.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname='xbz-image-uploader')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname='xbz-image-cycle' AND active) THEN
    RAISE NOTICE 'no-op confirmado: job obsoleto ausente, ciclo atual ativo';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (job obsoleto ausente, ciclo atual ativo) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
