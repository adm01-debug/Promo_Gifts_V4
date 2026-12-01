-- Rollback de 20261201050001_integration_credentials_hide_secret_value
-- Devolve o estado de produção de 2026-12-01: authenticated com SELECT de
-- tabela inteira em public.integration_credentials (relacl
-- authenticated=arwdm/postgres) e nenhum GRANT por coluna.
-- NAO usar em condições normais: admin volta a ler secret_value em claro.

REVOKE SELECT (
  id, provider, secret_name, description, credential_type, metadata,
  is_active, expires_at, created_by, created_at, updated_at, notes,
  updated_by, masked_suffix, length
) ON TABLE public.integration_credentials FROM authenticated;

GRANT SELECT ON TABLE public.integration_credentials TO authenticated;
