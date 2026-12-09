-- Liga fn_detect_recurring_errors_last_hour() à tela /admin/telemetria (card "Erros recorrentes").
-- Causa: a função (incidente 2026-10-13) só roda por SQL manual dos runbooks LOOP_ERRO_TRIGGER e
--   PICO_TRAFICO_INDEVIDO; o EXECUTE de authenticated foi revogado de propósito em 20261022000100
--   (achado de segurança) e o dono não consegue rodar SQL. frontend_telemetry não tem SELECT para
--   authenticated, então a tela não consegue agregar sozinha.
-- Solução (não reabre o EXECUTE da função original): wrapper SECURITY DEFINER com guarda is_admin()
--   (mesmo predicado da policy query_telemetry_select_admin) que delega à função original.
--   _min_occurrences é limitado a >= 1 (padrão 100). Quem não é admin recebe 42501.
-- Rollback: DROP FUNCTION IF EXISTS public.admin_recurring_errors_last_hour(integer);
--   (arquivo supabase/rollbacks/20261209190002_rollback.sql)
--
-- GUARD: fn_detect_recurring_errors_last_hour(integer) continua só com EXECUTE para service_role.

CREATE OR REPLACE FUNCTION public.admin_recurring_errors_last_hour(_min_occurrences integer DEFAULT 100)
RETURNS TABLE (
  source text,
  message text,
  occurrences bigint,
  first_seen timestamptz,
  last_seen timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden: requer papel admin' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT d.source, d.message, d.occurrences, d.first_seen, d.last_seen
  FROM public.fn_detect_recurring_errors_last_hour(GREATEST(COALESCE(_min_occurrences, 100), 1)) AS d;
END;
$$;

COMMENT ON FUNCTION public.admin_recurring_errors_last_hour(integer) IS
  'Erros recorrentes da última hora (query_telemetry + frontend_telemetry) para o card de /admin/telemetria. '
  'Wrapper admin-only (42501 para os demais) de fn_detect_recurring_errors_last_hour, que segue só com '
  'EXECUTE para service_role (20261022000100). _min_occurrences >= 1 (padrão 100).';

REVOKE EXECUTE ON FUNCTION public.admin_recurring_errors_last_hour(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_recurring_errors_last_hour(integer) TO authenticated, service_role;

-- Post-check: ACL esperado.
DO $$
BEGIN
  IF NOT has_function_privilege('authenticated', 'public.admin_recurring_errors_last_hour(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: authenticated sem EXECUTE em admin_recurring_errors_last_hour(integer)';
  END IF;
  IF has_function_privilege('anon', 'public.admin_recurring_errors_last_hour(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: anon com EXECUTE em admin_recurring_errors_last_hour(integer)';
  END IF;
  IF has_function_privilege('authenticated', 'public.fn_detect_recurring_errors_last_hour(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'post-check: authenticated com EXECUTE direto em fn_detect_recurring_errors_last_hour(integer)';
  END IF;
END
$$;
