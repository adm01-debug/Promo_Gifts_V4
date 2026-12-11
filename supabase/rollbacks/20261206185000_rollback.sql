-- Rollback de 20261206185000_biblioteca_pecas_kit
-- Apaga as linhas de gravação que a migration criou, devolve situação e ordem das que já existiam
-- e remove a biblioteca e as funções.
DELETE FROM public.kit_component_print_areas a
 WHERE a.kit_component_id IN (SELECT DISTINCT kit_component_id FROM public._bkp_kit_print_areas_20261206)
   AND NOT EXISTS (SELECT 1 FROM public._bkp_kit_print_areas_20261206 b WHERE b.id = a.id);
UPDATE public.kit_component_print_areas a
   SET is_active = b.is_active, technique_order = b.technique_order, updated_at = now()
  FROM public._bkp_kit_print_areas_20261206 b
 WHERE a.id = b.id AND (a.is_active IS DISTINCT FROM b.is_active OR a.technique_order IS DISTINCT FROM b.technique_order);
DROP TABLE IF EXISTS public._bkp_kit_print_areas_20261206;
DROP FUNCTION IF EXISTS public.fn_apply_kit_print_library(uuid);
DROP FUNCTION IF EXISTS public.fn_kit_component_library_techniques(uuid);
DROP TABLE IF EXISTS public.kit_component_print_library;
