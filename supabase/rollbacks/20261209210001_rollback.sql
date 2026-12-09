-- Rollback: 20261209210001_infra_ops_index_usage_ingestion_health
-- Remove os dois wrappers dev e devolve o EXECUTE de anon em fn_index_usage_report (estado anterior).
-- Efeito no front: as seções "Índices sem uso" e "Esteira de ingestão" de /admin/infra-ops mostram o estado de erro.
DROP FUNCTION IF EXISTS public.fn_dev_index_usage_report(integer, boolean);
DROP FUNCTION IF EXISTS public.fn_dev_ingestion_health();
GRANT EXECUTE ON FUNCTION public.fn_index_usage_report() TO anon;
