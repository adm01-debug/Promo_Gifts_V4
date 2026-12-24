-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- Indices e cron de limpeza de user_token_revocations (T37).
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- O efeito pedido ja existe ao vivo: idx_token_revocations_jti, idx_token_revocations_expires
-- e o cron job ativo 'cleanup-expired-token-revocations' (0 * * * *, active=true).
-- O unico item que o original pedia e nunca pode existir e o indice PARCIAL
-- 'WHERE expires_at > NOW()' - predicado nao-IMMUTABLE, rejeitado pelo Postgres em CREATE INDEX.
-- O indice nao-parcial cobre o mesmo lookup, entao nao ha perda funcional.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260525200106_corrections_token_revocation_index.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF to_regclass('public.user_token_revocations') IS NOT NULL
     AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND tablename='user_token_revocations'
                   AND indexname IN ('idx_token_revocations_jti','idx_token_revocations_expires'))
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname='cleanup-expired-token-revocations' AND active) THEN
    RAISE NOTICE 'no-op confirmado: indices e cron de revogacao de token presentes';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (indices e cron de revogacao de token presentes) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
