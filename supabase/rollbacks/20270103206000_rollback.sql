-- Rollback de 20270103206000_gravacao_do_item_pela_tabela_oficial.sql
drop trigger if exists trg_quote_items_gravacao_no_fim on public.quote_items;
drop trigger if exists trg_qip_gravacao_no_fim on public.quote_item_personalizations;
drop function if exists public.fn_quote_gravacao_no_fim();
alter table public.quote_item_personalizations drop constraint if exists qip_valores_nao_negativos;
alter table public.quote_items drop constraint if exists quote_items_valores_nao_negativos;
