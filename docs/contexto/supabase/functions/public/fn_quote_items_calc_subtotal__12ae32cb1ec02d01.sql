CREATE OR REPLACE FUNCTION public.fn_quote_items_calc_subtotal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  _bruto numeric;
begin
  _bruto := coalesce(new.quantity, 0) * coalesce(new.unit_price, 0) + coalesce(new.personalization_cost, 0);
  new.subtotal := greatest(0, _bruto - public.fn_quote_desconto_da_linha(_bruto, new.discount_percentage, new.discount_amount));
  return new;
end;
$function$
