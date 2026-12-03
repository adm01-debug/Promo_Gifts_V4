-- Rollback: 20260916201000_e19_comment_rls_deny_intentional.sql
--
-- A migration só grava COMMENT ON TABLE em duas tabelas — não altera RLS,
-- policy, GRANT, coluna ou dado. O rollback, portanto, é devolver os dois
-- comentários ao texto anterior.
--
-- Textos de origem, lidos em produção (doufsxqlfjyuvxuezpln) em 2026-12-02 via
-- obj_description(c.oid,'pg_class'), antes de a migration ser aplicada (ela
-- está ausente de supabase_migrations.schema_migrations). São reproduzidos
-- abaixo byte a byte; NÃO os reescreva "melhorando" o texto — o objetivo de um
-- rollback é restituir o estado exato, não propor um novo.
--
-- Idempotente: COMMENT ON TABLE sobrescreve sem erro, rode quantas vezes quiser.

DO $precondition$
BEGIN
  IF to_regclass('public.magazine_duplicate_requests') IS NULL
     OR to_regclass('public.anon_catalog_grant_audit_log') IS NULL THEN
    RAISE EXCEPTION 'Rollback abortado: uma das duas tabelas do E19 não existe mais — reavaliar antes de restituir comentário';
  END IF;
END;
$precondition$;

COMMENT ON TABLE public.magazine_duplicate_requests IS
  'Ledger de idempotência para pedidos de duplicação de revistas. A chave composta por ator e idempotency_key impede cópias duplicadas e relaciona origem/edição solicitada ao novo registro.';

COMMENT ON TABLE public.anon_catalog_grant_audit_log IS
  'Snapshots de auditoria dos grants de leitura do catálogo para anon, com contagem de violações e detalhes JSON da checagem.';

DO $postcondition$
BEGIN
  IF obj_description('public.magazine_duplicate_requests'::regclass, 'pg_class')
     NOT LIKE 'Ledger de idempotência%' THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: comentário de magazine_duplicate_requests não voltou ao texto anterior';
  END IF;
  IF obj_description('public.anon_catalog_grant_audit_log'::regclass, 'pg_class')
     NOT LIKE 'Snapshots de auditoria%' THEN
    RAISE EXCEPTION 'Pós-condição do rollback falhou: comentário de anon_catalog_grant_audit_log não voltou ao texto anterior';
  END IF;
END;
$postcondition$;
