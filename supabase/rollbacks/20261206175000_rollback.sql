-- Rollback de 20261206175000_material_borossilicato_pelo_texto
-- Remove os materiais criados pela migration e devolve material, parte, percentual, ordem,
-- situação e nota das linhas trocadas ou religadas (cópia em _bkp_material_boro_20261206).
DELETE FROM public.product_materials pm
 WHERE pm.notes = 'texto do produto cita borossilicato (20261206175000)'
   AND NOT EXISTS (SELECT 1 FROM public._bkp_material_boro_20261206 b WHERE b.id = pm.id);
-- primeiro desliga (o gatilho de percentuais só soma linhas ligadas), depois devolve o resto
UPDATE public.product_materials pm
   SET is_active = false
  FROM public._bkp_material_boro_20261206 b
 WHERE pm.id = b.id AND pm.notes LIKE '%(20261206175000)%' AND NOT COALESCE(b.is_active, true);
UPDATE public.product_materials pm
   SET material_id = b.material_id, part = b.part, percentage = b.percentage, sort_order = b.sort_order,
       is_active = b.is_active, notes = b.notes, updated_at = now()
  FROM public._bkp_material_boro_20261206 b
 WHERE pm.id = b.id AND pm.notes LIKE '%(20261206175000)%';
DROP TABLE IF EXISTS public._bkp_material_boro_20261206;
