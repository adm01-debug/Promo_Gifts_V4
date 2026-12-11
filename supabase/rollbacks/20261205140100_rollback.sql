-- Rollback de 20261205140100_kit_material_reconcile_aplicar
-- Devolve o material anterior (ouro e prata, linha a linha) a partir da copia e remove a copia.
UPDATE public.product_kit_components c
   SET material_type_id = b.material_type_id,
       secondary_material_type_id = b.secondary_material_type_id,
       updated_at = now()
  FROM public._bkp_kit_material_20261205b b
 WHERE b.camada = 'ouro' AND c.id = b.row_id;
UPDATE public.kit_component_padronizacao s
   SET material_type_id = b.material_type_id,
       secondary_material_type_id = b.secondary_material_type_id,
       updated_at = now()
  FROM public._bkp_kit_material_20261205b b
 WHERE b.camada = 'prata' AND s.id = b.row_id;
DROP TABLE IF EXISTS public._bkp_kit_material_20261205b;
