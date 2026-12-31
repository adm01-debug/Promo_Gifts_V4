-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103205000_preco_de_catalogo_no_item_do_orcamento.sql
drop trigger if exists trg_quote_items_catalog_price on public.quote_items;
drop function if exists public.fn_quote_items_catalog_price();
commit;
