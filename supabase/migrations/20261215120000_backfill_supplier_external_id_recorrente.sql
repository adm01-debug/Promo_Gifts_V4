-- PR 1.3 do plano PIM/Promo Supply V2 -- backfill de supplier_external_id.
--
-- A migration 20261121223000 preencheu o campo UMA vez (21/11/2026) e nunca
-- mais rodou, entao todo produto/variante importado depois ficou sem o id do
-- fornecedor. Medido em 07/12/2026: 7.075 variantes ativas sem o id, 100% com
-- supplier_sku preenchido. Desse universo, amostra de 300 mostrou 137 (46%)
-- resgatavel por supplier_sku no proprio supplier_products_raw.
--
-- Esta migration faz o que a anterior nao fazia:
--   1. mantem as 2 fontes ja conhecidas (join por product_id / variant_id);
--   2. agrega a fonte supplier_sku, que cobre o que a importacao recente criou;
--   3. deixa o backfill RECORRENTE, para a importacao nao reabrir a lacuna.
--
-- Reexecutavel: so toca linha nula ou divergente.
-- Rollback: supabase/rollbacks/20261215120000_rollback.sql

-- 1) Produtos/pessoas: id vindo do raw vinculado por id
with src as (
  select distinct on (product_id) product_id, raw_data->>'IdProduto' as id_produto
  from public.supplier_products_raw
  where raw_data ? 'IdProduto' and product_id is not null
  order by product_id, imported_at desc
)
update public.products p
set supplier_external_id = src.id_produto
from src
where src.product_id = p.id
  and p.supplier_external_id is distinct from src.id_produto;

with src as (
  select distinct on (variant_id) variant_id, raw_data->>'IdProduto' as id_produto
  from public.supplier_products_raw
  where raw_data ? 'IdProduto' and variant_id is not null
  order by variant_id, imported_at desc
)
update public.product_variants v
set supplier_external_id = src.id_produto
from src
where src.variant_id = v.id
  and v.supplier_external_id is distinct from src.id_produto;

-- 2) Funcao recorrente: as 2 fontes acima + resgate por supplier_sku
create or replace function public.fn_backfill_supplier_external_id()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_total integer := 0;
  v_n integer;
begin
  -- fonte A: raw vinculado por variant_id
  with src as (
    select distinct on (variant_id) variant_id, raw_data->>'IdProduto' as id_produto
    from public.supplier_products_raw
    where raw_data ? 'IdProduto' and variant_id is not null
    order by variant_id, imported_at desc
  )
  update public.product_variants v
  set supplier_external_id = src.id_produto
  from src
  where src.variant_id = v.id
    and v.supplier_external_id is distinct from src.id_produto;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- fonte B: raw vinculado por product_id (nivel produto)
  with src as (
    select distinct on (product_id) product_id, raw_data->>'IdProduto' as id_produto
    from public.supplier_products_raw
    where raw_data ? 'IdProduto' and product_id is not null
    order by product_id, imported_at desc
  )
  update public.products p
  set supplier_external_id = src.id_produto
  from src
  where src.product_id = p.id
    and p.supplier_external_id is distinct from src.id_produto;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- fonte C: resgate por supplier_sku, para variante sem id cujo raw atual
  -- nao carrega mais o vinculo. So usa quando o sku aponta para UM unico id,
  -- para nao introduzir adivinhacao.
  with por_sku as (
    select supplier_sku, min(raw_data->>'IdProduto') as id_produto, count(distinct raw_data->>'IdProduto') as n
    from public.supplier_products_raw
    where raw_data ? 'IdProduto' and supplier_sku is not null
    group by supplier_sku
  )
  update public.product_variants v
  set supplier_external_id = por_sku.id_produto
  from por_sku
  where por_sku.supplier_sku = v.supplier_sku
    and por_sku.n = 1
    and v.supplier_external_id is null;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  return v_total;
end;
$fn$;

revoke all on function public.fn_backfill_supplier_external_id() from public, anon, authenticated;

select cron.unschedule('backfill-supplier-external-id')
where exists (select 1 from cron.job where jobname = 'backfill-supplier-external-id');

select cron.schedule(
  'backfill-supplier-external-id',
  '17 */6 * * *',
  $cron$select public.fn_backfill_supplier_external_id();$cron$
);