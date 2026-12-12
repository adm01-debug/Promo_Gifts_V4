-- Rollback: 20261209140003_fn_backfill_eco_links_sem_anon
-- Devolve o EXECUTE a anon (estado anterior). Nenhum dado é tocado.
GRANT EXECUTE ON FUNCTION public.fn_backfill_eco_links() TO anon;
