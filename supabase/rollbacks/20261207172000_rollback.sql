-- Rollback de 20261207172000_grant_select_views_auditoria_gravacao
--
-- Devolve as três views ao estado anterior: leitura só por `service_role`.
-- Nenhum dado é tocado e nenhuma política de RLS é alterada.
--
-- Efeito no front: o painel de cobertura de gravação
-- (src/components/engraving/EngravingCoveragePanel.tsx) volta a mostrar o
-- estado de erro "permission denied for view" para usuários logados.

BEGIN;

REVOKE SELECT ON public.v_audit_paradoxos_gravacao FROM authenticated;
REVOKE SELECT ON public.v_audit_cobertura_tecnicas FROM authenticated;
REVOKE SELECT ON public.v_gravacao_cobertura FROM authenticated;

COMMIT;
