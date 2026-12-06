-- Rollback de 20261205151500_categoria_squeeze_canetas_metal
-- Devolve categoria, categoria principal, nome, travas e categorias extras ao estado da copia.
-- Vinculos primeiro: o gatilho de product_category_assignments sincroniza
-- products.main_category_id com a categoria principal; os produtos vem depois.
-- remove so os vinculos criados pela migration (os que nao estavam na copia)
DELETE FROM public.product_category_assignments pca
 USING public._bkp_categoria_20261205 b
 WHERE pca.product_id = b.product_id
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(b.pca) e WHERE (e->>'category_id')::uuid = pca.category_id);
UPDATE public.product_category_assignments pca SET is_primary = false
  FROM public._bkp_categoria_20261205 b WHERE pca.product_id = b.product_id AND pca.is_primary;
UPDATE public.product_category_assignments pca SET is_primary = true
  FROM public._bkp_categoria_20261205 b, jsonb_array_elements(b.pca) e
 WHERE pca.product_id = b.product_id AND pca.category_id = (e->>'category_id')::uuid
   AND (e->>'is_primary')::boolean;
-- sem isto o gatilho fn_products_capture_manual_edits re-trava category_id na volta
SELECT set_config('app.write_source', 'pipeline', true);
UPDATE public.products p
   SET category_id = b.category_id, main_category_id = b.main_category_id,
       category_name = b.category_name, locked_fields = b.locked_fields
  FROM public._bkp_categoria_20261205 b
 WHERE p.id = b.product_id;
DROP TABLE IF EXISTS public._bkp_categoria_20261205;
