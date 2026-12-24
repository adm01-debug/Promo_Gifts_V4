-- Rollback de 20261206175900_material_desfaz_auto_2802_contradiz_nome
-- Devolve situação, percentual e nota dos materiais tocados (cópia em _bkp_material_auto2802_20261206).
-- Primeiro desliga os religados (o gatilho de percentuais só soma linhas ligadas), depois religa o Auto.
UPDATE public.product_materials pm
   SET is_active = b.is_active, notes = b.notes, updated_at = now()
  FROM public._bkp_material_auto2802_20261206 b
 WHERE pm.id = b.id AND NOT COALESCE(b.is_active, true)
   AND pm.notes LIKE '%(20261206175900)%';
UPDATE public.product_materials pm
   SET is_active = b.is_active, percentage = b.percentage, sort_order = b.sort_order, notes = b.notes,
       updated_at = now()
  FROM public._bkp_material_auto2802_20261206 b
 WHERE pm.id = b.id AND pm.notes LIKE '%(20261206175900)%';
DROP TABLE IF EXISTS public._bkp_material_auto2802_20261206;
