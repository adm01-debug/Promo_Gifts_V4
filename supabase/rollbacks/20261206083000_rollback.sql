-- Rollback: 20261206083000_frontend_telemetry_admin_read
--
-- Volta ao estado anterior: tabela somente-escrita (RLS habilitada, so as duas
-- policies de INSERT) e sem a funcao de leitura agregada. Nenhum dado e
-- apagado em nenhuma direcao.

DROP FUNCTION IF EXISTS public.fn_frontend_telemetry_overview(integer);

DROP POLICY IF EXISTS frontend_telemetry_admin_read ON public.frontend_telemetry;
