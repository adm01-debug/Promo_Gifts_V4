CREATE OR REPLACE FUNCTION public.fn_propagate_default_discount()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
begin
  update public.seller_discount_limits
     set max_discount_percent = new.default_discount_percent
   where uses_default
     and max_discount_percent is distinct from new.default_discount_percent;
  return null;
end;
$function$
