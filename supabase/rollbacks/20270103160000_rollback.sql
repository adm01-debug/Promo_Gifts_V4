-- Rollback: 20270103160000_desconto_do_item_entra_no_total.sql
--
-- Volta ao estado de ANTES desta migration, supondo que a #6172
-- (20270103130000_total_do_orcamento_linha_a_linha) esta aplicada:
--   - fn_quote_items_calc_subtotal: texto que esta na producao (copiado com
--     pg_get_functiondef, nao de memoria) e a trigger com a lista de colunas anterior.
--   - fn_quote_somar_itens: texto exato da #6172 (sem o desconto do item).
-- Na volta, o desconto do item por valor deixa de entrar no total do orcamento e o
-- percentual do item deixa de valer -- exatamente o comportamento de antes.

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

create or replace function public.fn_quote_somar_itens(_quote_id uuid, _acrescimo numeric)
returns table (itens bigint, subtotal_real numeric, subtotal_apresentado numeric)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  with fator as (
    select 1 + least(50, greatest(0, coalesce(_acrescimo, 0))) / 100.0 as f
  ), linhas as (
    select i.quantity * i.unit_price as produto_real,
           i.quantity * round(i.unit_price * fator.f, 2) as produto,
           coalesce(g.real, i.personalization_cost, 0) as gravacao_real,
           coalesce(g.apresentada, round(coalesce(i.personalization_cost, 0) * fator.f, 2)) as gravacao
      from public.quote_items i
     cross join fator
      left join lateral (
        select sum(p.total_cost) as real, sum(round(p.total_cost * fator.f, 2)) as apresentada
          from public.quote_item_personalizations p
         where p.quote_item_id = i.id
      ) g on true
     where i.quote_id = _quote_id
  )
  select count(*),
         round(coalesce(sum(produto_real + gravacao_real), 0), 2),
         round(coalesce(sum(produto + gravacao), 0), 2)
    from linhas;
$$;
revoke all on function public.fn_quote_somar_itens(uuid, numeric) from public, anon, authenticated;
comment on function public.fn_quote_somar_itens(uuid, numeric) is
  'Soma dos itens do orcamento, sem e com acrescimo, arredondando linha a linha como a tela.';