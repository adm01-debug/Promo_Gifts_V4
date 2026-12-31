-- Desconto do item entra no total do orcamento (total = soma das linhas).
--
-- Rollback: supabase/rollbacks/20270103160000_rollback.sql
--
-- Dois defeitos antigos, medidos na producao em 2026-12-31:
--   1. discount_amount no item baixava quote_items.subtotal (fn_quote_items_calc_subtotal)
--      mas o total do orcamento era somado do bruto (fn_quotes_recalc_subtotal_from_items):
--      linha e total desencontrados na proposta.
--   2. discount_percentage no item nao entrava em conta nenhuma: gravava e nao mudava nada.
--      A trigger BEFORE so dispara para quantity/unit_price/personalization_cost/discount_amount.
--
-- Regra unica, agora: o subtotal da linha (ja com o desconto do item, percentual
-- tendo precedencia sobre o valor) e a unica fonte do total do orcamento. O
-- percentual do item incide sobre quantidade x preco + gravacoes da propria linha.
--
-- Nao regrava orcamento existente: a funcao so roda quando o cabecalho ou um item muda.
-- Orcamentos aprovados/convertidos seguem intocados. Reaplicavel.

create or replace function public.fn_quote_items_calc_subtotal()
returns trigger
language plpgsql
security definer
set search_path to pg_catalog, public, pg_temp
as $$
declare
  _bruto    numeric(12,2);
  _desconto numeric(12,2);
begin
  _bruto := coalesce(new.quantity, 0) * coalesce(new.unit_price, 0)
          + coalesce(new.personalization_cost, 0);

  -- Percentual do item tem precedencia sobre o valor (mesma regra do desconto do orcamento).
  if coalesce(new.discount_percentage, 0) > 0 then
    _desconto := round(_bruto * least(100, greatest(0, new.discount_percentage)) / 100.0, 2);
  else
    _desconto := coalesce(new.discount_amount, 0);
  end if;

  new.subtotal := greatest(0, round(_bruto - _desconto, 2));
  return new;
end;
$$;
revoke all on function public.fn_quote_items_calc_subtotal() from public, anon, authenticated;

-- A trigger precisa acordar tambem quando o percentual muda (antes so o valor acordava).
drop trigger if exists trg_quote_items_calc_subtotal on public.quote_items;
create trigger trg_quote_items_calc_subtotal
  before insert or update of quantity, unit_price, personalization_cost,
                             discount_amount, discount_percentage
  on public.quote_items
  for each row execute function public.fn_quote_items_calc_subtotal();

create or replace function public.fn_quotes_recalc_subtotal_from_items()
returns trigger
language plpgsql
security definer
set search_path to pg_catalog, public, pg_temp
as $$
declare
  _quote_id    uuid;
  _quote_status text;
  _markup      numeric;
  _disc_amount_db numeric;
  _disc_pct    numeric;
  _ship_type   text;
  _ship_cost   numeric;
  _real_subtotal numeric(12,2);
  _new_subtotal  numeric(12,2);
  _ship_value    numeric(12,2);
  _disc_value    numeric(12,2);
  _new_total     numeric(12,2);
begin
  _quote_id := coalesce(new.quote_id, old.quote_id);
  if _quote_id is null then return coalesce(new, old); end if;

  select status,
         least(50, greatest(0, coalesce(negotiation_markup_percent, 0))),
         coalesce(discount_amount, 0),
         coalesce(discount_percent, 0),
         shipping_type,
         coalesce(shipping_cost, 0)
    into _quote_status, _markup, _disc_amount_db, _disc_pct, _ship_type, _ship_cost
    from public.quotes where id = _quote_id;

  -- Nao mexer em quotes aprovados/convertidos (imutaveis)
  if _quote_status in ('approved', 'converted') then
    return coalesce(new, old);
  end if;

  select coalesce(sum(subtotal), 0) into _real_subtotal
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
$$;
revoke all on function public.fn_quotes_recalc_subtotal_from_items() from public, anon, authenticated;
comment on function public.fn_quotes_recalc_subtotal_from_items() is
  'Recalcula quotes.subtotal/total/discount_amount a partir do subtotal de cada linha (que ja desconta o desconto do item), aplicando negotiation_markup_percent e discount_percent. Total do orcamento e sempre a soma das linhas.';

do $$
begin
  if not exists (
    select 1 from pg_trigger
     where tgname = 'trg_quote_items_calc_subtotal'
       and tgrelid = 'public.quote_items'::regclass
       and not tgisinternal
  ) then
    raise exception 'trg_quote_items_calc_subtotal nao criada';
  end if;
end $$;