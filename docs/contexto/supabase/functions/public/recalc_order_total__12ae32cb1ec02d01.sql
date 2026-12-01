CREATE OR REPLACE FUNCTION public.recalc_order_total()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_order_id uuid;
  v_items_subtotal numeric;
BEGIN
  v_order_id := COALESCE(NEW.order_id, OLD.order_id);

  -- order_items.subtotal já é o valor da linha (fn_order_items_calc_subtotal + CHECK).
  SELECT COALESCE(SUM(oi.subtotal), 0)
    INTO v_items_subtotal
    FROM public.order_items oi
   WHERE oi.order_id = v_order_id;

  UPDATE public.orders o
  SET subtotal = v_items_subtotal,
      total = ROUND(
        v_items_subtotal
        - COALESCE(o.discount_amount,0)
        + COALESCE(o.shipping_cost,0)
        + COALESCE(o.tax_amount,0)
      ,2),
      updated_at = now()
  WHERE o.id = v_order_id;

  RETURN COALESCE(NEW, OLD);
END$function$
