-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Desativar o cron xbz-image-uploader (edge function inexistente).
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- O job 'xbz-image-uploader' nao existe mais em cron.job (medido em 2026-12-12) - foi substituido
-- pela familia 'xbz-image-cycle' (jobid 327, '*/15 1-8 * * *', active), que e a edge function viva.
-- A cadeia de 3 migrations (desativar -> allowlist do secret -> reativar) ficou obsoleta inteira:
-- nao existe funcao xbz-image-uploader nem o secret XBZ_IMAGE_UPLOADER_CRON_SECRET no vault.
-- O objetivo de negocio (processar imagens XBZ) e cumprido pelo ciclo atual.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261027220000_deactivate_xbz_image_uploader_cron.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname='xbz-image-uploader')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname='xbz-image-cycle' AND active) THEN
    RAISE NOTICE 'no-op confirmado: uploader obsoleto ausente e ciclo de imagens XBZ ativo';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (uploader obsoleto ausente e ciclo de imagens XBZ ativo) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
