CREATE OR REPLACE FUNCTION public.fn_backfill_supplier_external_id()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
