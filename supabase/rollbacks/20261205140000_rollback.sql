-- Rollback de 20261205140000_dicionario_material_pecas_kit
-- Remove as entradas novas do dicionario (equivalencias caem em cascata) e o tipo "Pedra"
-- se nenhum produto/peca o usar.
DELETE FROM public.supplier_materials
 WHERE raw_data->>'origem' = '20261205140000_dicionario_material_pecas_kit';
DELETE FROM public.material_types t
 WHERE t.slug = 'pedra'
   AND t.description LIKE '%20261205140000%'
   AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.material_id = t.id)
   AND NOT EXISTS (SELECT 1 FROM public.product_kit_components c WHERE t.id IN (c.material_type_id, c.secondary_material_type_id));
