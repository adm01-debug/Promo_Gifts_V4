-- Rollback de 20261209050004_religa_gatilhos_conexoes.sql
-- Remove os dois gatilhos religados. As funções de gatilho ficam (já existiam órfãs antes).
-- Voltar ao estado anterior significa: sincronização de external_connections só pelo botão manual
-- e histórico de testes de conexão sem teto de 200 por conexão.

DROP TRIGGER IF EXISTS sync_external_connections_on_credential_change ON public.integration_credentials;
DROP TRIGGER IF EXISTS trg_trim_connection_test_history ON public.connection_test_history;
