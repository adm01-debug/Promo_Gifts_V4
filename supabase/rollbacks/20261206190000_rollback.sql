-- Rollback de 20261206190000_fn_novidades_pipeline
DROP FUNCTION IF EXISTS public.fn_novelty_set_flags(uuid, boolean, boolean, text);
DROP FUNCTION IF EXISTS public.fn_novelties_by_source();
DROP FUNCTION IF EXISTS public.fn_novelty_health();
DROP FUNCTION IF EXISTS public.fn_novelties_pipeline_stats();
DROP FUNCTION IF EXISTS public.fn_novelties_pipeline_list(text, text, text, text, integer, integer);
-- O DROP das funcoes acima remove tambem os grants/revokes delas.
