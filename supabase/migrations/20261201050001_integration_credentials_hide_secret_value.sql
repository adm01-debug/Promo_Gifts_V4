-- Migration: 20261201050001_integration_credentials_hide_secret_value
-- authenticated deixa de ler integration_credentials.secret_value (valor em
-- claro das chaves de API); continua lendo as outras 15 colunas.
--
-- Causa: authenticated tem SELECT de tabela inteira em
-- public.integration_credentials (relacl authenticated=arwdm, nenhum GRANT
-- por coluna). A RLS "Admins can view integration credentials" filtra só por
-- is_admin_or_above(auth.uid()), então qualquer admin lê pelo PostgREST o
-- valor de todas as credenciais (ROBOFLOW_API_KEY, CLOUDFLARE_API_TOKEN etc.).
-- Revogar só a coluna não basta enquanto existir o GRANT de tabela.
--
-- Verificado ao vivo (produção doufsxqlfjyuvxuezpln, 2026-12-01):
--   - has_column_privilege('authenticated', ..., 'secret_value', 'SELECT') = true;
--     anon sem nenhum privilégio; 21 linhas na tabela.
--   - Único leitor no front: src/pages/admin/AdminConexoesStatusPage.tsx:76-77
--     (select 'secret_name, length, updated_at'); o front não grava na tabela.
--   - Quem lê secret_value são edges com service_role (não afetadas):
--     _shared/credentials.ts:443/599, webhook-inbound/index.ts:239,
--     secrets-manager/index.ts (client service, linha 92).
--   - Triggers tg_integration_credentials_derive (BEFORE, lê NEW) e
--     trg_integration_credentials_updated_at não consultam a tabela; as
--     funções sync_external_connections_from_credentials são SECURITY DEFINER;
--     nenhuma view depende da tabela.
--   - A tabela não está em nenhuma publicação (pg_publication_tables vazio):
--     o Realtime de CredentialsChangedBanner.tsx não muda com esta migration.
--
-- Fix: troca o SELECT de tabela de authenticated por SELECT nas 15 colunas
-- sem segredo. INSERT/UPDATE/DELETE e as policies (admin) ficam iguais.
-- Mover os valores para o Vault é outra etapa (P1 nº 30 da auditoria).
--
-- Rollback: supabase/rollbacks/20261201050001_rollback.sql
-- approved-by: adm01-debug
--
-- Verificação pós-apply:
--   SELECT has_column_privilege('authenticated','public.integration_credentials','secret_value','SELECT');  -- false
--   SELECT has_column_privilege('authenticated','public.integration_credentials','secret_name','SELECT');   -- true
--   SELECT has_table_privilege('authenticated','public.integration_credentials','SELECT');                 -- false
--   SELECT has_column_privilege('service_role','public.integration_credentials','secret_value','SELECT');  -- true

REVOKE SELECT ON TABLE public.integration_credentials FROM authenticated;

GRANT SELECT (
  id, provider, secret_name, description, credential_type, metadata,
  is_active, expires_at, created_by, created_at, updated_at, notes,
  updated_by, masked_suffix, length
) ON TABLE public.integration_credentials TO authenticated;
