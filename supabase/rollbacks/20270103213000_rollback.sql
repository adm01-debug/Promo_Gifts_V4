-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103213000_minimo_na_edicao_e_funcoes_internas.sql
drop trigger if exists trg_quote_items_assert_moq_edicao on public.quote_items;
grant execute on function public.fn_sm_pipeline_health(), public.fn_site_pipeline_health(uuid),
  public.fn_check_login_allowed(text, text, text, text), public.mcp_kv_set(text, text, jsonb),
  public.mcp_kv_try_lock(text, text, integer), public.mcp_kv_check_secret(text), public.zapp_catalog_stats()
  to authenticated;
commit;
