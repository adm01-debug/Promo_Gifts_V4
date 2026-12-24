-- Rollback: 20261208235000_spot_subtipo_no_depara
-- Tira o campo SubType do de-para da Spot | Stricker, os codigos de subtipo criados pela migration (e os
-- destinos deles) e devolve os COMMENT ao que eram. supplier_subtype_category_map e fn_spot_gold_enrich nao
-- foram alteradas pela migration. A copia public._bkp_depara_spot_subtipo_20261208 fica guardada.

DELETE FROM public.supplier_field_mappings
 WHERE supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
   AND target_field = 'categories' AND transform_config ->> 'migration' = '20261208235000';

DO $$
BEGIN
  -- so sai codigo criado pela migration e que nao estava na copia de antes
  DELETE FROM public.supplier_category_mappings m
   USING public.supplier_categories sc
   WHERE m.supplier_category_id = sc.id
     AND sc.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
     AND sc.raw_data ->> 'migration' = '20261208235000'
     AND (to_regclass('public._bkp_depara_spot_subtipo_20261208') IS NULL
          OR NOT EXISTS (SELECT 1 FROM public._bkp_depara_spot_subtipo_20261208 b WHERE b.supplier_category_id = sc.id));
  DELETE FROM public.supplier_categories sc
   WHERE sc.supplier_id = 'bcfc0d02-44c6-48ae-8472-12b1a3f3d8e0'
     AND sc.raw_data ->> 'migration' = '20261208235000'
     AND (to_regclass('public._bkp_depara_spot_subtipo_20261208') IS NULL
          OR NOT EXISTS (SELECT 1 FROM public._bkp_depara_spot_subtipo_20261208 b WHERE b.supplier_category_id = sc.id));
END $$;

-- textos de antes (o da tabela e o da copia do banco de 02/12; a funcao nao tinha comentario)
COMMENT ON TABLE public.supplier_subtype_category_map IS
  'Mapeamento por fornecedor entre descrição/código de subtipo externo e categoria canônica public.categories, com método de correspondência e timestamps de manutenção.';
COMMENT ON FUNCTION public.fn_spot_gold_enrich(uuid, text) IS NULL;
