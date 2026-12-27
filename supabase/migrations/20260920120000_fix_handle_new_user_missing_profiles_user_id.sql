-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Preencher profiles.user_id no handle_new_user().
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Ja cumprido ao vivo: o corpo de public.handle_new_user() insere (id, user_id, email, ...)
-- usando NEW.id nas duas primeiras colunas (confirmado por position('NEW.id' in prosrc)).
-- profiles.user_id e nullable, com 0 de 86 linhas nulas - o backfill que a migration faria
-- nao tem alvo. A correcao entrou por outra migration antes desta.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260920120000_fix_handle_new_user_missing_profiles_user_id.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname='handle_new_user' AND position('NEW.id' IN prosrc) > 0)
     AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id IS NULL) THEN
    RAISE NOTICE 'no-op confirmado: handle_new_user preenche user_id e nao ha profiles sem user_id';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (handle_new_user preenche user_id e nao ha profiles sem user_id) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
