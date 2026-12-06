-- Rollback de 20261206210000_sublimacao_tecido_por_material
-- Religa as técnicas de sublimação desligadas e devolve a nota original.
UPDATE public.print_area_techniques pat
   SET is_active = b.is_active, notes = b.notes, updated_at = now()
  FROM public._bkp_sublimacao_tecido_20261206 b
 WHERE pat.id = b.id;
DROP TABLE IF EXISTS public._bkp_sublimacao_tecido_20261206;
