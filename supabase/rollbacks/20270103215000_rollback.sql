-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103215000_custo_por_outros_caminhos.sql
-- De proposito NAO devolve a leitura de custo nem a escrita de aviso em nome do sistema.
drop function if exists public.fn_custos_embalagem_inclusa(uuid);
commit;
