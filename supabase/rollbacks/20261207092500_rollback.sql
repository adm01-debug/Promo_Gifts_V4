-- Rollback de 20261207092500_view_metadado_credenciais_integracao
--
-- Remove a view de metadado. Nenhum dado e tocado: integration_credentials,
-- suas politicas e seus GRANTs ficam exatamente como estao.
--
-- Efeito de reverter: a tela /admin/conexoes/status volta a mostrar o alerta
-- "Falha ao carregar diagnostico" com zero cards, porque `authenticated` nao tem
-- SELECT na tabela integration_credentials.

DROP VIEW IF EXISTS public.v_integration_credentials_metadata;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'v_integration_credentials_metadata'
  ) THEN
    RAISE EXCEPTION 'post-check: a view v_integration_credentials_metadata continua existindo';
  END IF;
  RAISE NOTICE 'post-check ok: view removida';
END $$;
