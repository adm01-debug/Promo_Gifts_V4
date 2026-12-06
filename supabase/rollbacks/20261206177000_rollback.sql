-- Rollback de 20261206177000_material_auto_2802_incertos_pesquisados
-- Remove os materiais criados, devolve os tocados (cópia em _bkp_material_incertos_20261206)
-- e remove os tipos Juta e Percalux se ninguém mais os usar.
DELETE FROM public.product_materials pm
 WHERE pm.notes = 'corpo: pesquisa do Auto 28/02 (20261206177000)'
   AND NOT EXISTS (SELECT 1 FROM public._bkp_material_incertos_20261206 b WHERE b.id = pm.id);
UPDATE public.product_materials pm SET is_active = false
  FROM public._bkp_material_incertos_20261206 b
 WHERE pm.id = b.id AND NOT COALESCE(b.is_active, true);
UPDATE public.product_materials pm
   SET material_id = b.material_id, part = b.part, percentage = b.percentage, sort_order = b.sort_order,
       is_active = b.is_active, notes = b.notes, updated_at = now()
  FROM public._bkp_material_incertos_20261206 b
 WHERE pm.id = b.id;
DELETE FROM public.material_types mt
 WHERE mt.slug IN ('juta', 'percalux') AND mt.description LIKE '%Criado na 20261206177000.%'
   AND NOT EXISTS (SELECT 1 FROM public.product_materials pm WHERE pm.material_id = mt.id);
DROP TABLE IF EXISTS public._bkp_material_incertos_20261206;
