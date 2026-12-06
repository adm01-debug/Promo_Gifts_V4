-- Rollback: remove a persistência dos workflows de /admin/workflows (20261206060000).
-- Apaga histórico de execuções antes da definição (FK ON DELETE CASCADE, mas a
-- ordem explícita evita depender dela). Inclui as linhas soft-deleted.
DROP TABLE IF EXISTS public.ai_workflow_runs;
DROP TABLE IF EXISTS public.ai_workflows;
DELETE FROM public.system_kill_switches WHERE switch_name = 'edge_run_workflow';