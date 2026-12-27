-- O custo da gravacao da embalagem inclusa sai da leitura direta: so por fn_custos_embalagem_inclusa.
--
-- Rollback: supabase/rollbacks/20270103216000_rollback.sql
-- Aplicar depois do site que usa a funcao da 20270103215000. Nao muda dado. Reaplicavel.

revoke select on public.included_packaging_techniques from public, anon, authenticated;
grant select (id, packaging_id, technique_id, technique_code, technique_name, is_recommended, has_custom_pricing,
  min_quantity, max_colors, notes, display_order, active, created_at, updated_at)
  on public.included_packaging_techniques to authenticated;
