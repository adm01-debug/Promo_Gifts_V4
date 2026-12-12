-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Adicionar XBZ_IMAGE_UPLOADER_CRON_SECRET ao allowlist.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Obsoleto pela mesma cadeia: sem a edge function xbz-image-uploader e sem o secret no vault,
-- adicionar a entrada ao allowlist de get_edge_function_secret so criaria uma chave morta
-- (o proprio original exige o secret pre-existente como pre-condicao, que nao vale).
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261027233000_add_xbz_image_uploader_secret_to_allowlist.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name='XBZ_IMAGE_UPLOADER_CRON_SECRET') THEN
    RAISE NOTICE 'no-op confirmado: secret obsoleto nao existe no vault (nada a liberar)';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (secret obsoleto nao existe no vault (nada a liberar)) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
