-- Rollback de 20270103205000_preco_de_catalogo_no_item_do_orcamento.sql
drop trigger if exists trg_quote_items_catalog_price on public.quote_items;
drop function if exists public.fn_quote_items_catalog_price();
