-- Preco do fornecedor nas visoes de giro e de inteligencia: so para quem ja pode ver custo.
--
-- Rollback: supabase/rollbacks/20270103170000_rollback.sql
--
-- Decisao do dono (16/12/2026): custo nao vai a usuario logado comum. As duas visoes trazem, entre os dados de
-- giro, o ultimo preco do fornecedor. O resto delas continua igual para todos; so essa coluna passa a vir vazia
-- para quem nao e supervisor ou acima. fn_product_market_intelligence le a visao e acompanha.
-- Nenhuma tela usa as duas colunas. Mesma regra de fn_custos_visiveis (20270102120000). Nao muda dado, nome,
-- tipo nem permissao. Reaplicavel.

CREATE OR REPLACE FUNCTION public.fn_pode_ver_custo()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  -- conexao direta (rotina agendada, psql) e servidor seguem vendo
  SELECT coalesce(session_user <> 'authenticator'
      OR auth.role() = 'service_role'
      OR public.is_supervisor_or_above((SELECT auth.uid())), false);
$function$;
REVOKE ALL ON FUNCTION public.fn_pode_ver_custo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_pode_ver_custo() TO authenticated, service_role;
COMMENT ON FUNCTION public.fn_pode_ver_custo() IS
  'Quem chama pode ver custo e preco de fornecedor? Supervisor ou acima, servidor e conexao direta.';

CREATE OR REPLACE VIEW public.mv_stock_velocity WITH (security_invoker=false) AS
 SELECT variant_supplier_source_id,
    supplier_id,
    supplier_branch_id,
    variant_id,
    product_id,
    current_stock,
    CASE WHEN ( SELECT public.fn_pode_ver_custo()) THEN current_price END::numeric(12,4) AS current_price,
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
    CASE WHEN ( SELECT public.fn_pode_ver_custo()) THEN avg_current_price END AS avg_current_price,
    abc_classification,
    turnover_score,
    is_hot_product,
    is_stagnant,
    is_negotiation_opportunity,
    is_stockout_risk,
    has_frequent_restock,
    refreshed_at
   FROM analytics.mv_product_intelligence;
