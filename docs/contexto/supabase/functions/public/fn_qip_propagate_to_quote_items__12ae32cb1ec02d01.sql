CREATE OR REPLACE FUNCTION public.fn_qip_propagate_to_quote_items()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
declare
  _quote_item_id uuid := coalesce(new.quote_item_id, old.quote_item_id);
  _custo         numeric(12,2);
begin
  select coalesce(sum(total_cost), 0) into _custo
    from public.quote_item_personalizations
   where quote_item_id = _quote_item_id;

  update public.quote_items
     set personalization_cost = _custo,
         has_personalization = (_custo > 0),
         updated_at = now()
   where id = _quote_item_id
     and personalization_cost is distinct from _custo;

  if not found then
    perform public.fn_quote_recalcular_se_fechou(q.computed_quote_id)
       from (select i.quote_id as computed_quote_id from public.quote_items i where i.id = _quote_item_id) q;
  end if;
  return coalesce(new, old);
end;
$function$
