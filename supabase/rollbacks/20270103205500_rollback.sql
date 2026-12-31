-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103205500_gravacao_do_item_pela_tabela_oficial.sql
drop trigger if exists trg_quote_items_gravacao_no_fim on public.quote_items;
drop trigger if exists trg_qip_gravacao_no_fim on public.quote_item_personalizations;
drop function if exists public.fn_quote_gravacao_no_fim();
alter table public.quote_items drop constraint if exists quote_items_valores_nao_negativos;
commit;
