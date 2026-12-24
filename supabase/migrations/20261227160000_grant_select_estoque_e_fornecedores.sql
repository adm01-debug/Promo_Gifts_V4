-- Migration: 20261227160000_grant_select_estoque_e_fornecedores
-- Rollback: supabase/rollbacks/20261227160000_rollback.sql
--
-- Causa (medida em producao, somente leitura, 15/12/2026, has_table_privilege por OID + pg_policies):
--   stock_daily_summary, stock_snapshots e suppliers tem policy de SELECT para `authenticated`
--   e NAO tem GRANT SELECT para `authenticated`:
--     public.stock_daily_summary -> anon=false authenticated=false service_role=true
--     public.stock_snapshots     -> anon=false authenticated=false service_role=true
--     public.suppliers           -> anon=false authenticated=false service_role=true
--   Policy sem GRANT nao serve para nada: o PostgREST barra antes da RLS. Varredura completa em public
--   (policies SELECT/ALL com role authenticated, relkind r/p/v/m, has_table_privilege = false) devolveu
--   exatamente estas 3 tabelas (mais 4 _bkp_* de backup, sem uso).
--
-- Efeito do bug (telas que nao funcionam para usuario logado):
--   src/hooks/inventory/useSupplierReliability.ts:89            (stock_snapshots)
--   src/hooks/stock/stockPagination.ts:100+                     (stock_daily_summary, sparkline/StockHistoryChart)
--   src/hooks/products/useFiscalHealth.ts:248                   (suppliers)
--   src/hooks/products/useSimilarityGroups.ts:148               (suppliers)
--   src/hooks/products/useCategoryReviewQueue.ts:175            (suppliers)
--   src/hooks/admin/useReprocessCatalog.ts:176                  (suppliers)
--   fn_market_intelligence_macro / fn_product_market_intelligence (SECURITY INVOKER, executaveis por
--   authenticated) leem stock_daily_summary -> permission denied em producao.
--
-- A migration 20260531140000_rest_native_read_rls_stock_similar.sql criou as policies de SELECT para
-- anon/authenticated assumindo que o GRANT existia ("A tabela ja e legivel por todo authenticated"),
-- mas nunca concedeu o privilegio.
--
-- Escopo minimo: so `authenticated`. `anon` NAO recebe nada novo - o acesso anonimo continua exatamente
-- como esta hoje. A RLS continua valendo: as policies USING (true) destas 3 tabelas ja eram as donas da
-- decisao de leitura.
--
-- Idempotente: GRANT e idempotente; tabela ausente em ambiente novo e ignorada (to_regclass).

do $$
declare
  alvo text;
begin
  foreach alvo in array array['stock_daily_summary', 'stock_snapshots', 'suppliers'] loop
    if to_regclass('public.' || alvo) is null then
      raise notice 'grant select: tabela public.% nao existe - ignorada', alvo;
      continue;
    end if;
    execute format('grant select on table public.%I to authenticated', alvo);
    raise notice 'grant select: public.% -> authenticated', alvo;
  end loop;
end
$$;