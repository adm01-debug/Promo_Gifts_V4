-- Rollback de 20261213124000_restaura_search_path_produto_e_xbz.sql
--
-- Devolve `search_path = public` as duas funcoes, que e o estado achatado que
-- existia antes da correcao. Use apenas se a correcao precisar ser desfeita.
--
-- ATENCAO: com search_path=public estas funcoes voltam a estourar
-- `function unaccent(text) does not exist`, e a escrita em products quebra.

ALTER FUNCTION public.fn_update_product_search_vector() SET search_path = public;
ALTER FUNCTION public.fn_xbz_populate_images_from_site(uuid, boolean) SET search_path = public;