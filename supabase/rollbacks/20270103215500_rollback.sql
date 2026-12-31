-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de 20270103215500_custo_da_embalagem_fora_da_leitura.sql
-- De proposito NAO devolve a leitura do custo. Por isso fn_best_packaging_price tambem fica como esta: a versao anterior
-- le a tabela com a permissao de quem chama e daria erro. Se faltar coluna nao sensivel, corrigir em migration nova.
select 1;
commit;
