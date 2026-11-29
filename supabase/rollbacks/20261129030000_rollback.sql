-- Rollback de 20261129030000_remove_pg_temp_mcp_kv
-- Restaura o estado medido em producao antes da correcao (com pg_temp).
-- Use apenas se a remocao quebrar algum caminho de resolucao.

ALTER FUNCTION public.mcp_kv_check_secret(text)
  SET search_path TO 'pg_catalog', 'vault', 'extensions', 'public', 'pg_temp';

ALTER FUNCTION public.mcp_kv_get(text, text)
  SET search_path TO 'public', 'pg_temp';

ALTER FUNCTION public.mcp_kv_set(text, text, jsonb)
  SET search_path TO 'public', 'pg_temp';

ALTER FUNCTION public.mcp_kv_try_lock(text, text, integer)
  SET search_path TO 'public', 'pg_temp';