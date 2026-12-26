-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Restringir SELECT em collection_item_reactions.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- public.collection_item_reactions NAO EXISTE em public - esta em archive.collection_item_reactions
-- (medido 2026-12-12), ou seja, a tabela foi aposentada e o dado arquivado. As reacoes vivas
-- hoje sao magazine_public_reactions e comparison_reactions(archive). Nao ha policy a endurecer.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260708123339_2b83e1a9-4b54-473f-bbc0-1e6b0170bf0c.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regclass('public.collection_item_reactions') IS NULL
     AND to_regclass('archive.collection_item_reactions') IS NOT NULL THEN
    RAISE NOTICE 'no-op confirmado: tabela aposentada para archive';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (tabela aposentada para archive) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
