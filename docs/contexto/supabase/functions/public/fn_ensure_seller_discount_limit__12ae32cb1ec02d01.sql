CREATE OR REPLACE FUNCTION public.fn_ensure_seller_discount_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.role = 'vendedor'::public.app_role then
    insert into public.seller_discount_limits (user_id, max_discount_percent, uses_default, set_by, notes)
    values (
      new.user_id,
      0,
      true,
      coalesce(new.granted_by, new.user_id),
      'Limite criado automaticamente quando user virou vendedor (A1-2). Segue o padrao geral.'
    )
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$function$
