CREATE OR REPLACE FUNCTION public.fn_block_products_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  RAISE EXCEPTION 'produto não se apaga: use pedido de desativação'
    USING ERRCODE = '42501',
          DETAIL = CASE WHEN TG_OP = 'DELETE'
                        THEN format('products.id=%s sku=%s', OLD.id, OLD.sku)
                        ELSE 'TRUNCATE em public.products' END,
          HINT = 'Peça a desativação em /admin/descontinuados (fn_request_product_deactivation); um humano aprova.';
END;
$function$
