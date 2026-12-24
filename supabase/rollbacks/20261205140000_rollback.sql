-- Rollback de 20261205140000_dicionario_material_pecas_kit
-- Remove as entradas novas do dicionario (equivalencias caem em cascata), os tipos do grupo
-- "Pedras" que nenhum produto/peca usa e o grupo, se ficar vazio.
DELETE FROM public.supplier_materials
 WHERE raw_data->>'origem' = '20261205140000_dicionario_material_pecas_kit';
DELETE FROM public.material_types t
 WHERE t.slug IN ('pedra', 'pedra-sabao', 'marmore', 'ardosia', 'granito')
   AND t.description LIKE '%20261205140000%'
   AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.material_id = t.id)
   AND NOT EXISTS (SELECT 1 FROM public.product_kit_components c WHERE t.id IN (c.material_type_id, c.secondary_material_type_id));
DELETE FROM public.material_groups g
 WHERE g.slug = 'pedras'
   AND g.description LIKE '%20261205140000%'
   AND NOT EXISTS (SELECT 1 FROM public.material_types t WHERE t.group_id = g.id);
