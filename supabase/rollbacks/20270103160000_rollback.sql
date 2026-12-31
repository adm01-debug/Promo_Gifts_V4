-- Rollback: 20270103160000_desconto_do_item_entra_no_total.sql
--
-- Volta as duas funcoes ao texto que esta na producao (copiado com pg_get_functiondef,
-- nao de memoria) e a trigger para a lista de colunas anterior. Na volta, o desconto do
-- item por valor deixa de entrar no total do orcamento e o percentual do item deixa de
-- valer -- exatamente o comportamento de antes.

create or replace function public.fn_quote_items_calc_subtotal()
returns trigger
language plpgsql
set search_path to pg_catalog, public
as $function$
begin
  new.subtotal := coalesce(new.quantity, 0) * coalesce(new.unit_price, 0)
                + coalesce(new.personalization_cost, 0)
                - coalesce(new.discount_amount, 0);
  return new;
end $function$;

drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost, discount_amount
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();

create or replace function public.fn_quotes_recalc_subtotal_from_items()
returns trigger
language plpgsql
security definer
set search_path to public
as $function$
declare
  _quote_id uuid;
  _quote_status text;
  _markup numeric;
  _disc_amount_db numeric;
  _disc_pct numeric;
  _ship_type text;
  _ship_cost numeric;
  _real_subtotal numeric(12,2);
  _new_subtotal numeric(12,2);
  _ship_value numeric(12,2);
  _disc_value numeric(12,2);
  _new_total numeric(12,2);
begin
  _quote_id := coalesce(new.quote_id, old.quote_id);
  if _quote_id is null then return coalesce(new, old); end if;

  select
    status,
    least(50, greatest(0, coalesce(negotiation_markup_percent, 0))),
    coalesce(discount_amount, 0),
    coalesce(discount_percent, 0),
    shipping_type,
    coalesce(shipping_cost, 0)
  into _quote_status, _markup, _disc_amount_db, _disc_pct, _ship_type, _ship_cost
  from public.quotes where id = _quote_id;

  if _quote_status in ('approved', 'converted') then
    return coalesce(new, old);
  end if;

  select coalesce(sum(quantity * unit_price + coalesce(personalization_cost, 0)), 0)
  into _real_subtotal
  from public.quote_items
  where quote_id = _quote_id;

  _new_subtotal := round(_real_subtotal * (1 + _markup / 100.0), 2);

  if _disc_pct > 0 then
    _disc_value := round(_new_subtotal * (_disc_pct / 100.0), 2);
  else
    _disc_value := _disc_amount_db;
  end if;

  _ship_value := case when _ship_type = 'fob_pre' then _ship_cost else 0 end;

  _new_total := _new_subtotal - _disc_value + _ship_value;

  update public.quotes
  set subtotal = _new_subtotal,
      total = _new_total,
      discount_amount = _disc_value,
      updated_at = now()
  where id = _quote_id
    and (subtotal is distinct from _new_subtotal
      or total is distinct from _new_total
      or discount_amount is distinct from _disc_value);

  return coalesce(new, old);
end;
$function$;