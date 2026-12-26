-- Rollback de 20261227190000_grant_select_estoque_e_fornecedores.sql
-- Devolve o estado anterior medido em 15/12/2026: authenticated sem SELECT nestas 3 tabelas.
-- Atencao: isto re-quebra useSupplierReliability, sparkline de estoque, seletores de fornecedor
-- e fn_market_intelligence_macro em producao. So use se o GRANT tiver sido concedido por engano.
do $$
declare
  alvo text;
begin
  foreach alvo in array array['stock_daily_summary', 'stock_snapshots', 'suppliers'] loop
    if to_regclass('public.' || alvo) is null then
      continue;
    end if;
    execute format('revoke select on table public.%I from authenticated', alvo);
  end loop;
end
$$;
