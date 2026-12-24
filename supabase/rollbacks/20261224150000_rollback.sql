-- Rollback de 20261224150000_corrige_v_site_price_bands_preco_do_brinde.sql
-- Restaura a definicao de 20261212010000_create_site_views_zd09.sql (a que
-- devolve R$ 0,00 em todos os SKUs -- use so para reverter a migration).
-- Ver o bloco original em supabase/migrations/20261212010000_create_site_views_zd09.sql
-- a partir de "Z-153 . v_site_price_bands".
DROP VIEW IF EXISTS public.v_site_price_bands;
-- Recriar executando novamente o bloco Z-153 da 20261212010000.
