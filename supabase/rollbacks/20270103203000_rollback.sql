-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103203000_vendedor_do_orcamento_so_pela_gestao.sql
drop trigger if exists trg_quotes_seller_guard on public.quotes;
drop function if exists public.fn_quotes_seller_guard();
commit;
