-- Rollback: 20261214120000_create_consent_logs.sql
-- Remove apenas o que a migration criou. Nao ha dado de negocio a preservar: a
-- tabela nasce vazia e so passa a receber linhas depois do deploy do app.

DROP TRIGGER IF EXISTS trg_consent_logs_append_only ON public.consent_logs;
DROP FUNCTION IF EXISTS public.fn_consent_logs_append_only();
DROP FUNCTION IF EXISTS public.record_consent(text, text, boolean, text);
DROP TABLE IF EXISTS public.consent_logs;