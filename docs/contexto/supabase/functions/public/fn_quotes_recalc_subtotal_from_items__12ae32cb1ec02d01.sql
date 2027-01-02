CREATE OR REPLACE FUNCTION public.fn_quotes_recalc_subtotal_from_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
begin
  perform public.fn_quote_recalcular_se_fechou(coalesce(new.quote_id, old.quote_id));
  return coalesce(new, old);
end;
$function$
