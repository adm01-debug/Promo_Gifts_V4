-- Tres portas laterais: valor de estoque a custo, custo da gravacao da embalagem e link de kit.
--
-- Rollback: supabase/rollbacks/20270103215000_rollback.sql
--
-- 1. mv_stock_rupture_alert, vw_rupture_gap_purchase e mv_ema_kpi_by_level trazem valor a custo e sao legiveis por
--    qualquer logado. As telas ja leem por rotinas que conferem o papel; a leitura direta sai.
-- 2. fn_custos_embalagem_inclusa devolve o custo da gravacao da embalagem a quem pode ver custo. A coluna sai da leitura
--    direta na 20270103216000, depois do site que usa esta funcao.
-- 3. O vendedor so cria link publico de kit que e dele ou que ele edita. Quem criou e o dono do kit veem e desativam o
--    link, mesmo que quem criou tenha perdido a edicao; o kit de um link nao muda depois de criado. APLICAR ANTES DA 20261227100000, que abre a
--    leitura publica por link. Hoje ha 0 links.
-- 4. fn_notify_user escrevia aviso para qualquer pessoa em nome do sistema; nenhuma tela ou rotina a usa.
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

create or replace function public.dono_do_kit(p_kit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (select 1 from public.custom_kits k where k.id = p_kit_id and k.user_id = auth.uid());
$$;
revoke all on function public.dono_do_kit(uuid) from public, anon;
grant execute on function public.dono_do_kit(uuid) to authenticated, service_role;

drop policy if exists "Sellers can manage own kit share tokens" on public.kit_share_tokens;
drop policy if exists kit_share_tokens_ler on public.kit_share_tokens;
create policy kit_share_tokens_ler on public.kit_share_tokens for select to authenticated
  using (seller_id = (select auth.uid()) or public.dono_do_kit(kit_id));
drop policy if exists kit_share_tokens_criar on public.kit_share_tokens;
create policy kit_share_tokens_criar on public.kit_share_tokens for insert to authenticated
  with check (seller_id = (select auth.uid())
    and (public.dono_do_kit(kit_id) or public.is_kit_editor(kit_id, (select auth.uid()))));
drop policy if exists kit_share_tokens_alterar on public.kit_share_tokens;
create policy kit_share_tokens_alterar on public.kit_share_tokens for update to authenticated
  using (seller_id = (select auth.uid()) or public.dono_do_kit(kit_id))
  with check (seller_id = (select auth.uid()) or public.dono_do_kit(kit_id));
drop policy if exists kit_share_tokens_apagar on public.kit_share_tokens;
create policy kit_share_tokens_apagar on public.kit_share_tokens for delete to authenticated
  using (seller_id = (select auth.uid()) or public.dono_do_kit(kit_id));
-- so o que se muda num link pronto: situacao, prazo e para quem e
revoke update on public.kit_share_tokens from authenticated;
grant update (status, expires_at, client_name, client_email) on public.kit_share_tokens to authenticated;

revoke execute on function public.fn_notify_user(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
