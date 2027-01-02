CREATE OR REPLACE FUNCTION public.fn_seller_discount_limit_default()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO '', 'pg_temp'
AS $function$
declare
  v_padrao numeric;
begin
  if not new.uses_default then
    return new;
  end if;
  select r.default_discount_percent into v_padrao from public.quote_commercial_rules r;
  -- valor proprio gravado sem mexer em uses_default (tela antiga) = excecao
  if tg_op = 'UPDATE' and old.uses_default
     and new.max_discount_percent is distinct from old.max_discount_percent
     and new.max_discount_percent is distinct from v_padrao then
    new.uses_default := false;
    return new;
  end if;
  new.max_discount_percent := coalesce(v_padrao, new.max_discount_percent);
  return new;
end;
$function$
