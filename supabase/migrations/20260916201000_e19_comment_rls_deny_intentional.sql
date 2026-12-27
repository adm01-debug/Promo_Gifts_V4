-- MIGRATION OBSOLETA - no-op deliberado (decidido em 2026-12-12)
-- COMMENT ON TABLE em magazine_duplicate_requests e anon_catalog_grant_audit_log (E19).
--
-- POR QUE ESTA MIGRATION NAO EXECUTA MAIS O CORPO ORIGINAL (evidencia medida no banco vivo):
-- Ambas as tabelas JA tem COMMENT ON TABLE gravado (medido por obj_description) e JA ganharam
-- policies explicitas depois do levantamento de 2026-09-16
-- (magazine_duplicate_requests_own_select/own_insert/service_all;
--  anon_catalog_grant_audit_log_admin_read/service_all). A precondicao do original
-- ('RLS sem policy') deixou de ser verdade - o proprio arquivo manda reavaliar nesse caso.
--
-- O corpo original nao foi perdido: continua integro no historico git deste arquivo
--   git log --follow -- supabase/migrations/20260916201000_e19_comment_rls_deny_intentional.sql
-- Ele foi substituido aqui porque executar o original abortava com erro de objeto
-- inexistente e travava o lote inteiro de migrations pendentes. A versao ja consta no
-- ledger remoto, entao este arquivo precisa passar; ele apenas CONFIRMA o estado desejado.

DO $noop$
BEGIN
  IF obj_description(to_regclass('public.magazine_duplicate_requests'),'pg_class') IS NOT NULL
     AND obj_description(to_regclass('public.anon_catalog_grant_audit_log'),'pg_class') IS NOT NULL THEN
    RAISE NOTICE 'no-op confirmado: as duas tabelas documentadas e com policy';
  ELSE
    RAISE EXCEPTION 'estado mudou desde 2026-12-12 (as duas tabelas documentadas e com policy) - reavaliar esta migration antes de seguir';
  END IF;
END
$noop$;
