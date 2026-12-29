-- Rollback de 20270104020000_item_fora_do_catalogo.sql

drop policy if exists sourced_item_settings_select on public.sourced_item_settings;
drop policy if exists sourced_item_settings_update on public.sourced_item_settings;
drop policy if exists sourced_item_cost_sellers_select on public.sourced_item_cost_sellers;
drop policy if exists sourced_item_cost_sellers_insert on public.sourced_item_cost_sellers;
drop policy if exists sourced_item_cost_sellers_update on public.sourced_item_cost_sellers;
drop policy if exists sourced_items_select on public.sourced_items;
drop policy if exists sourced_items_insert on public.sourced_items;
drop policy if exists sourced_items_update on public.sourced_items;
drop policy if exists sourced_item_costs_select on public.sourced_item_costs;
drop policy if exists sourced_item_costs_insert on public.sourced_item_costs;
drop policy if exists sourced_item_requests_select on public.sourced_item_requests;
drop policy if exists sourced_item_requests_insert on public.sourced_item_requests;
drop policy if exists sourced_item_requests_update on public.sourced_item_requests;

drop function if exists public.fn_item_fora_pedir_cotacao(uuid, jsonb);
drop function if exists public.fn_item_fora_salvar(jsonb);
drop function if exists public.fn_catalogo_parecidos(text, integer);
drop function if exists public.fn_pode_informar_custo();

drop trigger if exists trg_sourced_item_stamp on public.sourced_items;
drop function if exists public.fn_sourced_item_stamp();
drop function if exists public.fn_sourced_normalize(text);

alter table public.quote_commercial_rules drop column if exists manual_item_mode;
alter table public.quote_items
  drop column if exists sourced_item_id,
  drop column if exists sourced_cost_id,
  drop column if exists price_status;

drop table if exists public.sourced_item_requests;
drop table if exists public.sourced_item_costs;
drop table if exists public.sourced_items;
drop table if exists public.sourced_item_cost_sellers;
drop table if exists public.sourced_item_settings;

drop policy if exists cotacoes_de_item_insert on storage.objects;
drop policy if exists cotacoes_de_item_select on storage.objects;
delete from storage.buckets where id = 'cotacoes-de-item';