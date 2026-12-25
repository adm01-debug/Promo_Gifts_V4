-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Corrigir policy perigosa em ai_description_queue.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- public.ai_description_queue NAO EXISTE (nem em public nem em archive) e nao ha nenhuma
-- referencia a ela em src/ ou supabase/functions/ (grep em 2026-12-12). A tabela nunca chegou
-- a producao, entao a policy perigosa tambem nunca existiu. Arquivo mantido como registro.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260602130000_fix_ai_description_queue_rls_policy.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regclass('public.ai_description_queue') IS NULL THEN
    RAISE NOTICE 'no-op confirmado: ai_description_queue inexistente (feature nunca foi a producao)';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (ai_description_queue inexistente (feature nunca foi a producao)) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
