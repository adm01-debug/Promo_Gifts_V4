-- O custo da gravacao da embalagem inclusa sai da leitura direta (so por fn_custos_embalagem_inclusa), e o preco que o
-- fornecedor cobra pela embalagem (supplier_packagings.unit_price) fica so com o servidor.
--
-- Rollback: supabase/rollbacks/20270103215500_rollback.sql
-- A comparacao de precos de embalagem do administrador passa a ler por fn_best_packaging_price, que confere o papel.
-- Ela tambem respondia erro de tipo no nome do fornecedor; corrigido aqui.
-- Aplicar depois do site que usa a funcao da 20270103215000 e le as duas tabelas por coluna. Nao muda dado. Reaplicavel.

revoke select on public.included_packaging_techniques from public, anon, authenticated;
grant select (id, packaging_id, technique_id, technique_code, technique_name, is_recommended, has_custom_pricing,
  min_quantity, max_colors, notes, display_order, active, created_at, updated_at)
  on public.included_packaging_techniques to authenticated;

revoke select on public.supplier_packagings from public, anon, authenticated;
grant select (id, supplier_id, packaging_id, supplier_code, supplier_name, currency, min_order_quantity, is_available,
  lead_time_days, last_price_update, active, created_at, updated_at)
  on public.supplier_packagings to authenticated;

create or replace function public.fn_best_packaging_price(p_packaging_id uuid, p_quantity integer default 1)
returns table (supplier_id uuid, supplier_name character varying, unit_price numeric, total_price numeric, lead_time_days integer)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select sp.supplier_id, s.name::character varying, sp.unit_price, sp.unit_price * p_quantity, sp.lead_time_days
    from public.supplier_packagings sp
    join public.suppliers s on s.id = sp.supplier_id
   where public.fn_pode_ver_custo()
     and sp.packaging_id = p_packaging_id and sp.active and sp.is_available and sp.min_order_quantity <= p_quantity
   order by sp.unit_price
   limit 5;
$$;
revoke all on function public.fn_best_packaging_price(uuid, integer) from public, anon;
grant execute on function public.fn_best_packaging_price(uuid, integer) to authenticated, service_role;
comment on function public.fn_best_packaging_price(uuid, integer) is
  'Ate 5 fornecedores da embalagem, do menor preco. Vazio para quem nao pode ver custo.';
