-- Quantidade minima do produto conferida tambem ao editar o item, e sete funcoes internas voltam a ser so do servidor.
--
-- Rollback: supabase/rollbacks/20270103213000_rollback.sql
--
-- 1. O gatilho da quantidade minima so olhava o item novo: baixar a quantidade depois passava. Agora confere quando a
--    quantidade ou o produto mudam. Item antigo que ja estava abaixo do minimo continua editavel nos outros campos.
-- 2. Estas funcoes sao chamadas so com a chave do servidor (medido em 27/12/2026: nenhuma chamada de usuario logado).
-- Nao muda dado. Reaplicavel.

drop trigger if exists trg_quote_items_assert_moq_edicao on public.quote_items;
create trigger trg_quote_items_assert_moq_edicao
  before update of quantity, product_id on public.quote_items
  for each row
  when (new.quantity is distinct from old.quantity or new.product_id is distinct from old.product_id)
  execute function public.fn_quote_items_assert_moq();

revoke execute on function public.fn_sm_pipeline_health() from public, anon, authenticated;
revoke execute on function public.fn_site_pipeline_health(uuid) from public, anon, authenticated;
revoke execute on function public.fn_check_login_allowed(text, text, text, text) from public, anon, authenticated;
revoke execute on function public.mcp_kv_set(text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.mcp_kv_try_lock(text, text, integer) from public, anon, authenticated;
revoke execute on function public.mcp_kv_check_secret(text) from public, anon, authenticated;
revoke execute on function public.zapp_catalog_stats() from public, anon, authenticated;
grant execute on function public.fn_sm_pipeline_health(), public.fn_site_pipeline_health(uuid),
  public.fn_check_login_allowed(text, text, text, text), public.mcp_kv_set(text, text, jsonb),
  public.mcp_kv_try_lock(text, text, integer), public.mcp_kv_check_secret(text), public.zapp_catalog_stats()
  to service_role;
