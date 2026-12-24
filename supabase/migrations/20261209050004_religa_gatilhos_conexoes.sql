-- Rollback: supabase/rollbacks/20261209050004_rollback.sql
-- Religa dois gatilhos de conexões que existem no repo mas sumiram do banco vivo (drift).
--
-- Medido em 2026-12-09 (doufsxqlfjyuvxuezpln, só leitura):
--   * public.trg_sync_external_connections() e public.trim_connection_test_history() existem
--     (funções de gatilho órfãs), mas pg_trigger não tem gatilho algum que as chame:
--     integration_credentials só tem tg_integration_credentials_derive_biu e
--     trg_integration_credentials_updated_at; connection_test_history não tem nenhum.
--   * As migrations 20260425164021 / 20260425172528 (sync_external_connections_on_credential_change)
--     e 20260419185334 (trg_trim_connection_test_history) criaram os dois gatilhos e nenhuma migration
--     os removeu: foram derrubados fora do fluxo.
--   * connection_test_history tem 0 linhas hoje, então o primeiro disparo do gatilho de retenção
--     não apaga nada; ele só impede o crescimento sem limite (200 testes por conexão).
--
-- Efeito:
--   1) Mudança em integration_credentials com secret_name EXTERNAL_% volta a refletir o estado
--      (active/unconfigured) em external_connections na hora, em vez de só pelo botão manual
--      (fn_admin_sync_external_connections). A função de gatilho engole erros e só chama a
--      sync_external_connections_from_credentials (SECURITY DEFINER) quando o papel tem EXECUTE
--      (service_role, que é quem grava credencial pela edge secrets-manager).
--   2) Cada INSERT em connection_test_history volta a manter só os 200 testes mais recentes da conexão.
-- Sem mudança de GRANT. Idempotente (DROP TRIGGER IF EXISTS + CREATE TRIGGER).

DROP TRIGGER IF EXISTS sync_external_connections_on_credential_change ON public.integration_credentials;
CREATE TRIGGER sync_external_connections_on_credential_change
AFTER INSERT OR UPDATE OR DELETE ON public.integration_credentials
FOR EACH ROW
EXECUTE FUNCTION public.trg_sync_external_connections();

DROP TRIGGER IF EXISTS trg_trim_connection_test_history ON public.connection_test_history;
CREATE TRIGGER trg_trim_connection_test_history
AFTER INSERT ON public.connection_test_history
FOR EACH ROW
EXECUTE FUNCTION public.trim_connection_test_history();
