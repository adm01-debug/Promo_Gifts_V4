-- Tres portas laterais: valor de estoque a custo, custo da gravacao da embalagem e aviso em nome do sistema.
--
-- Rollback: supabase/rollbacks/20270103215000_rollback.sql
--
-- 1. mv_stock_rupture_alert, vw_rupture_gap_purchase e mv_ema_kpi_by_level trazem valor a custo e sao legiveis por
--    qualquer logado. As telas ja leem por rotinas que conferem o papel; a leitura direta sai.
-- 2. fn_custos_embalagem_inclusa devolve o custo da gravacao da embalagem a quem pode ver custo. A coluna sai da leitura
--    direta na 20270103215500, depois do site que usa esta funcao.
-- 3. fn_notify_user escrevia aviso para qualquer pessoa em nome do sistema; nenhuma tela ou rotina a usa.
-- Depende da 20270103170000 (fn_pode_ver_custo). Nao muda dado. Reaplicavel.

revoke select on public.mv_stock_rupture_alert from public, anon, authenticated;
revoke select on public.vw_rupture_gap_purchase from public, anon, authenticated;
revoke select on public.mv_ema_kpi_by_level from public, anon, authenticated;

create or replace function public.fn_custos_embalagem_inclusa(p_product_id uuid)
returns table (technique_id uuid, has_custom_pricing boolean, setup_cost numeric, unit_cost numeric)
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select t.id, t.has_custom_pricing, t.setup_cost, t.unit_cost
    from public.included_packaging_techniques t
    join public.product_included_packagings p on p.id = t.packaging_id
   where p.product_id = p_product_id and public.fn_pode_ver_custo();
$$;
revoke all on function public.fn_custos_embalagem_inclusa(uuid) from public, anon;
grant execute on function public.fn_custos_embalagem_inclusa(uuid) to authenticated, service_role;
comment on function public.fn_custos_embalagem_inclusa(uuid) is
  'Custo da gravacao das embalagens que acompanham o produto. Vazio para quem nao pode ver custo.';

revoke execute on function public.fn_notify_user(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
