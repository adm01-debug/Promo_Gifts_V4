-- O custo da gravacao da embalagem inclusa sai da leitura direta (so por fn_custos_embalagem_inclusa), e o preco que o
-- fornecedor cobra pela embalagem (supplier_packagings.unit_price) fica so com o servidor.
--
-- Rollback: supabase/rollbacks/20270103215500_rollback.sql
-- Aplicar depois do site que usa a funcao da 20270103215000 e le as duas tabelas por coluna. Nao muda dado. Reaplicavel.

revoke select on public.included_packaging_techniques from public, anon, authenticated;
grant select (id, packaging_id, technique_id, technique_code, technique_name, is_recommended, has_custom_pricing,
  min_quantity, max_colors, notes, display_order, active, created_at, updated_at)
  on public.included_packaging_techniques to authenticated;

revoke select on public.supplier_packagings from public, anon, authenticated;
grant select (id, supplier_id, packaging_id, supplier_code, supplier_name, currency, min_order_quantity, is_available,
  lead_time_days, last_price_update, active, created_at, updated_at)
  on public.supplier_packagings to authenticated;
