-- Rollback: 20261209060000_pipeline_known_issues_health_history_dev_rpcs
-- Remove as RPCs dev-gated de leitura. As tabelas pipeline_known_issues e pipeline_health_log não
-- são tocadas. Depois deste rollback os cartões de /admin/status (PipelineKnownIssuesCard e
-- PipelineHealthHistoryCard) voltam a ficar em erro até o front ser revertido junto.

DROP FUNCTION IF EXISTS public.fn_dev_pipeline_known_issues(text);
DROP FUNCTION IF EXISTS public.fn_dev_pipeline_health_history(integer);
