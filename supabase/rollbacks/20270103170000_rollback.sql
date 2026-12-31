-- Executar com: psql -v ON_ERROR_STOP=1 --single-transaction
-- BEGIN/COMMIT aqui dentro para que um RAISE EXCEPTION pare o arquivo inteiro,
-- e nao apenas o bloco que o levantou (achado do Supply, 31/12/2026).
begin;
-- Rollback de supabase/migrations/20270103170000_preco_de_fornecedor_nas_visoes_de_giro.sql
-- Devolve as duas visoes ao texto anterior.

CREATE OR REPLACE VIEW public.mv_stock_velocity WITH (security_invoker=false) AS
 SELECT variant_supplier_source_id,
    supplier_id,
    supplier_branch_id,
    variant_id,
    product_id,
    current_stock,
    current_price,
    last_update_date,
    total_depleted_7d,
    total_depleted_30d,
    total_depleted_90d,
    active_days_7d,
    active_days_30d,
    active_days_90d,
    avg_daily_depletion_7d,
    avg_daily_depletion_30d,
    avg_daily_depletion_90d,
    velocity_trend,
    days_to_stockout,
    total_restocked_30d,
    restock_events_30d,
    avg_days_between_restocks,
    price_changes_30d,
    refreshed_at
   FROM analytics.mv_stock_velocity;

CREATE OR REPLACE VIEW public.mv_product_intelligence WITH (security_invoker=false) AS
 SELECT product_id,
    total_depleted_30d,
    total_depleted_90d,
    total_current_stock,
    avg_depletion_7d,
    avg_depletion_30d,
    min_days_to_stockout,
    max_velocity_trend,
    total_restocked_30d,
    supplier_count,
    avg_current_price,
    abc_classification,
    turnover_score,
    is_hot_product,
    is_stagnant,
    is_negotiation_opportunity,
    is_stockout_risk,
    has_frequent_restock,
    refreshed_at
   FROM analytics.mv_product_intelligence;

DROP FUNCTION IF EXISTS public.fn_pode_ver_custo();
commit;
