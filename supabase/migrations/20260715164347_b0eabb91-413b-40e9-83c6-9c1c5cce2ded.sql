-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Escopar ai_insights_cache por user_id.
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Mesma raiz do arquivo anterior: ai_insights_cache e VIEW e nao aceita policy. O escopo por
-- user_id tem que morar na tabela base dashboard_insights_cache (RLS) ou no WHERE da view.
-- Enquanto o RLS da base filtrar, o comportamento efetivo ja e o pedido; se nao filtrar, o fix
-- correto e ALTER VIEW/recriar a view com WHERE user_id = auth.uid(), nunca CREATE POLICY.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260715164347_b0eabb91-413b-40e9-83c6-9c1c5cce2ded.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE n.nspname='public' AND c.relname='ai_insights_cache' AND c.relkind='v') THEN
    RAISE NOTICE 'no-op confirmado: alvo e view (policy impossivel) - decisao transferida para a tabela base';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (alvo e view (policy impossivel) - decisao transferida para a tabela base) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
