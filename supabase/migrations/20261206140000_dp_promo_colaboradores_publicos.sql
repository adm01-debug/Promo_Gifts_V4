-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- RPC de colaboradores publicos (banco do Departamento Pessoal).
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Esta migration pertence ao banco do DP (frjbfeamybqsejlvmqbl), nao ao Promo. No projeto Promo
-- public.colaboradores nao existe (medido) e nao ha funcao com nome 'colaborador' em pg_proc.
-- Aplicar aqui criaria uma SECURITY DEFINER apontando para tabela inexistente. Fica registrada
-- e precisa ser aplicada no projeto do DP, onde a tabela existe.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20261206140000_dp_promo_colaboradores_publicos.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regclass('public.colaboradores') IS NULL THEN
    RAISE NOTICE 'no-op confirmado: alvo pertence ao banco do DP (nao ao Promo)';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (alvo pertence ao banco do DP (nao ao Promo)) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
