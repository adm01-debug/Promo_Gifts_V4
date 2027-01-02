-- Rollback de 20270103215930_venda_ganha_chega_pelo_champions.sql
drop trigger if exists trg_crm_deals_ganho_pelo_champions on public.crm_deals;
drop function if exists public.fn_crm_deals_ganho_pelo_champions();
drop trigger if exists trg_quotes_negocio_acompanha on public.quotes;
drop function if exists public.fn_crm_deals_segue_orcamento();
