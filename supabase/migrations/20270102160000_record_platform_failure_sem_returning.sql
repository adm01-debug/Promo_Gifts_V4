-- Migration: 20270102160000_record_platform_failure_sem_returning
-- Rollback: supabase/rollbacks/20270102160000_rollback.sql
--
-- record_platform_failure roda como SECURITY INVOKER e usava INSERT ... RETURNING id. O RETURNING exige a
-- policy de SELECT de query_telemetry (so admin), entao a chamada de um usuario comum falhava por RLS.
-- O id passa a ser gerado antes do INSERT. A funcao continua INVOKER e a policy de INSERT
-- (user_id = auth.uid()) continua valendo. Nenhuma policy ou dado muda.

CREATE OR REPLACE FUNCTION public.record_platform_failure(
  p_operation text,
  p_table text DEFAULT NULL::text,
  p_rpc_name text DEFAULT NULL::text,
  p_duration_ms integer DEFAULT 0,
  p_error_message text DEFAULT NULL::text,
  p_is_503 boolean DEFAULT true,
  p_is_cold_start boolean DEFAULT false,
  p_retry_count integer DEFAULT 0
) RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  new_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.query_telemetry (
    id, operation, table_name, rpc_name, duration_ms, record_count, severity,
    error_message, error_kind, user_id, retry_count, cache_hit, is_503, is_cold_start
  ) VALUES (
    new_id, COALESCE(p_operation, 'unknown'), p_table, p_rpc_name,
    GREATEST(COALESCE(p_duration_ms, 0), 0), NULL, 'error',
    p_error_message, 'network', auth.uid(),
    GREATEST(COALESCE(p_retry_count, 0), 0), false,
    COALESCE(p_is_503, true), COALESCE(p_is_cold_start, false)
  );
  RETURN new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_platform_failure(text, text, text, integer, text, boolean, boolean, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_platform_failure(text, text, text, integer, text, boolean, boolean, integer)
  TO authenticated, service_role;
