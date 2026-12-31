-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- transaction: none
-- Rollback de 20270103223500_indice_da_busca_de_parecidos.sql. Rodar antes da volta da 20270103223000, que apaga a funcao do indice.
drop index concurrently if exists public.products_texto_de_busca_idx;
commit;
