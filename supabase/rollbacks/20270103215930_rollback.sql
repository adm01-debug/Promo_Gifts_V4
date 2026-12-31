-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103215930_venda_ganha_chega_pelo_champions.sql
drop trigger if exists trg_crm_deals_ganho_pelo_champions on public.crm_deals;
drop function if exists public.fn_crm_deals_ganho_pelo_champions();
drop trigger if exists trg_quotes_negocio_acompanha on public.quotes;
drop function if exists public.fn_crm_deals_segue_orcamento();
commit;
