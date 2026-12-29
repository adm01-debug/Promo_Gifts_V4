-- Rollback de 20270103215500_custo_da_embalagem_fora_da_leitura.sql
-- De proposito NAO devolve a leitura do custo. Por isso fn_best_packaging_price tambem fica como esta: a versao anterior
-- le a tabela com a permissao de quem chama e daria erro. Se faltar coluna nao sensivel, corrigir em migration nova.
select 1;
