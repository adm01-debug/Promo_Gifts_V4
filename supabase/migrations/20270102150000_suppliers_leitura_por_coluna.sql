-- Migration: 20270102150000_suppliers_leitura_por_coluna
-- Rollback: supabase/rollbacks/20270102150000_rollback.sql
--
-- Devolve o SELECT por coluna em public.suppliers para authenticated (mesma lista com grant hoje; fica fora so
-- api_credentials), conforme AGENTS.md, "Informacao restrita". Aplicar somente depois do deploy do front que grava
-- o fornecedor devolvendo so o id. Nao muda dados.

DO $mig$
BEGIN
  IF to_regclass('public.suppliers') IS NULL THEN
    RAISE NOTICE 'public.suppliers nao existe - ignorada';
    RETURN;
  END IF;

  REVOKE SELECT ON TABLE public.suppliers FROM authenticated;
  GRANT SELECT (id, name, code, cnpj, contact_name, email, phone, address, active, created_at, website, contact_person, payment_terms, delivery_time_days, minimum_order_value, notes, updated_at, organization_id, trading_name, api_type, api_base_url, min_order_value, shipping_terms, default_markup_percent, is_product_supplier, is_engraving_supplier, sync_enabled, sync_interval_minutes, last_full_sync_at, last_sync_status, last_sync_error, api_rate_limit_per_hour, priority, api_requests_current_hour, api_requests_reset_at, state_uf, tax_regime, inscricao_estadual, phone2, logo_url, low_stock_threshold) ON TABLE public.suppliers TO authenticated;

  IF has_table_privilege('authenticated', 'public.suppliers', 'SELECT')
     OR has_column_privilege('authenticated', 'public.suppliers', 'api_credentials', 'SELECT')
     OR NOT has_column_privilege('authenticated', 'public.suppliers', 'name', 'SELECT') THEN
    RAISE EXCEPTION 'pos-check: privilegios de suppliers fora do esperado';
  END IF;
END
$mig$;
