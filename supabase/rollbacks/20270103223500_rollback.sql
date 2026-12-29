-- transaction: none
-- Rollback de 20270103223500_indice_da_busca_de_parecidos.sql. Rodar antes da volta da 20270103223000, que apaga a funcao do indice.
drop index concurrently if exists public.products_texto_de_busca_idx;
