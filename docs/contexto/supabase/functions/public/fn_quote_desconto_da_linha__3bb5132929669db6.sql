CREATE OR REPLACE FUNCTION public.fn_quote_desconto_da_linha(_bruto numeric, _pct numeric, _valor numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  select least(greatest(0, coalesce(_bruto, 0)),
               case when coalesce(_pct, 0) > 0
                    then round(coalesce(_bruto, 0) * least(100, _pct) / 100.0, 2)
                    else greatest(0, coalesce(_valor, 0)) end);
$function$
