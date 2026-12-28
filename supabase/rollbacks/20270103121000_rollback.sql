-- Rollback de 20270103121000_category_external_aliases.sql
-- Fecha a tabela para todos e tira o gatilho. A tabela e o que ela guardar ficam: nada e apagado.
drop trigger if exists category_external_aliases_set_updated_at on public.category_external_aliases;
drop function if exists public.set_category_external_aliases_updated_at();
drop policy if exists category_external_aliases_select_authenticated on public.category_external_aliases;
drop policy if exists category_external_aliases_write_service on public.category_external_aliases;
drop policy if exists category_external_aliases_admin_write on public.category_external_aliases;
revoke all on public.category_external_aliases from anon, authenticated, service_role;
