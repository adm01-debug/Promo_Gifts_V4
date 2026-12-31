-- Rollback de 20270103203000_vendedor_do_orcamento_so_pela_gestao.sql
drop trigger if exists trg_quotes_seller_guard on public.quotes;
drop function if exists public.fn_quotes_seller_guard();
