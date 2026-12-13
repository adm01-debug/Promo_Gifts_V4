-- Rollback de 20261220195000: religa o mapeamento SPOT NoReplenishment -> is_stockout (estado de 13/12/2026).
UPDATE public.supplier_field_mappings
   SET is_active = true, updated_at = now()
 WHERE id = '4c01ccd6-2142-40b0-b893-273f02f1ebb8'
   AND source_field = 'NoReplenishment' AND target_field = 'is_stockout' AND NOT is_active;
